#include "GIGameMode.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "DrawDebugHelpers.h"
#include "Engine/DirectionalLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "GICameraPawn.h"
#include "GICoords.h"
#include "GIHUD.h"
#include "GIPlayerController.h"
#include "GIShipActor.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
constexpr double StepTime = 1.0 / 60;
constexpr int32 MaxStepsPerFrame = 26;
constexpr double BeamLife = 0.35;
constexpr double BlastLife = 0.9;

UMaterialInstanceDynamic* MakeMaterial(UObject* Owner, const FLinearColor& Color)
{
	UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	if (!Base) return nullptr;
	UMaterialInstanceDynamic* Material = UMaterialInstanceDynamic::Create(Base, Owner);
	Material->SetVectorParameterValue(TEXT("Color"), Color);
	return Material;
}
} // namespace

AGIGameMode::AGIGameMode()
{
	PrimaryActorTick.bCanEverTick = true;
	DefaultPawnClass = AGICameraPawn::StaticClass();
	PlayerControllerClass = AGIPlayerController::StaticClass();
	HUDClass = AGIHUD::StaticClass();
}

void AGIGameMode::BeginPlay()
{
	Super::BeginPlay();
	// AInfo oculta sus actores por defecto, y con ellos los asteroides.
	SetActorHiddenInGame(false);
	BuildSky();
}

// Iluminación y planeta provisionales, creados por código para no depender de un mapa guardado.
void AGIGameMode::BuildSky()
{
	const auto AddLight = [this](const FRotator& Rotation, float Intensity, const FLinearColor& Color, bool bShadows)
	{
		ADirectionalLight* Light = GetWorld()->SpawnActor<ADirectionalLight>(FVector::ZeroVector, Rotation);
		if (!Light) return;
		ULightComponent* Component = Light->GetLightComponent();
		Component->SetMobility(EComponentMobility::Movable);
		Component->SetIntensity(Intensity);
		Component->SetLightColor(Color);
		Component->SetCastShadows(bShadows);
	};
	AddLight(FRotator(-22, -55, 0), 5.0f, FLinearColor(1.0f, 0.86f, 0.7f), true);
	AddLight(FRotator(15, 130, 0), 0.35f, FLinearColor(0.4f, 0.55f, 1.0f), false);

	AStaticMeshActor* Planet = GetWorld()->SpawnActor<AStaticMeshActor>(FVector(200000, 1400000, -350000), FRotator::ZeroRotator);
	if (!Planet) return;
	UStaticMeshComponent* Mesh = Planet->GetStaticMeshComponent();
	Mesh->SetMobility(EComponentMobility::Movable);
	Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")));
	Mesh->SetMaterial(0, MakeMaterial(Planet, FLinearColor(0.45f, 0.22f, 0.1f)));
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->SetCastShadow(false);
	Planet->SetActorScale3D(FVector(9000));
}

void AGIGameMode::NewMatch(gi::Faction InPlayer, gi::Level Level)
{
	EndMatch();
	Player = InPlayer;
	const uint32 Seed = static_cast<uint32>(FMath::Rand());
	if (Player == gi::Faction::Human) Sim = MakeUnique<gi::Sim>(Seed, std::nullopt, Level);
	else Sim = MakeUnique<gi::Sim>(Seed, Level, std::nullopt);
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UMaterialInstanceDynamic* Material = MakeMaterial(this, FLinearColor(0.24f, 0.17f, 0.11f));
	for (const gi::Asteroid& Rock : Sim->asteroids)
	{
		UStaticMeshComponent* Mesh = NewObject<UStaticMeshComponent>(this);
		Mesh->SetStaticMesh(Sphere);
		Mesh->SetMaterial(0, Material);
		Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Mesh->RegisterComponent();
		Mesh->SetWorldLocationAndRotation(GIToWorld(Rock.pos), FRotator(Rock.spin * 60, Rock.spin * 97, 0));
		Rocks.Add(Mesh);
		RockAmount.Add(-1);
	}
	SyncAsteroids();
	SyncShips(1);
}

void AGIGameMode::EndMatch()
{
	for (const auto& Pair : ShipActors) if (Pair.Value) Pair.Value->Destroy();
	ShipActors.Empty();
	for (UStaticMeshComponent* Rock : Rocks) if (Rock) Rock->DestroyComponent();
	Rocks.Empty();
	RockAmount.Empty();
	Beams.Empty();
	Blasts.Empty();
	Sim.Reset();
	Accumulator = 0;
	bSimPaused = false;
}

void AGIGameMode::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!Sim) return;
	const double Delta = bSimPaused ? 0.0 : FMath::Min(static_cast<double>(DeltaSeconds), 0.1);
	Accumulator += Delta;
	for (int32 Step = 0; Accumulator >= StepTime && Step < MaxStepsPerFrame; Step++)
	{
		for (const gi::Ship* Ship : Sim->ships)
			if (const TObjectPtr<AGIShipActor>* Actor = ShipActors.Find(Ship->id)) (*Actor)->Capture(*Ship);
		Sim->step(StepTime);
		Accumulator -= StepTime;
	}
	HandleEvents();
	SyncShips(Accumulator / StepTime);
	SyncAsteroids();
	DrawEffects(Delta);
}

void AGIGameMode::HandleEvents()
{
	for (const gi::Event& Event : Sim->events)
	{
		if (Event.type == gi::EventType::Beam && (CanSee(*Event.ship) || CanSee(*Event.target)))
			Beams.Add({GIToWorld(Event.pos), GIToWorld(Event.target->pos), GIFactionColor(Event.faction).ToFColor(true), 0});
		else if (Event.type == gi::EventType::Boom && CanSee(*Event.ship))
			Blasts.Add({GIToWorld(Event.ship->pos), Event.ship->radius * GIUnitScale, 0});
	}
	Sim->events.clear();
}

void AGIGameMode::SyncShips(double Alpha)
{
	TSet<int32> Alive;
	for (const gi::Ship* Ship : Sim->ships)
	{
		Alive.Add(Ship->id);
		TObjectPtr<AGIShipActor>& Actor = ShipActors.FindOrAdd(Ship->id);
		if (!Actor)
		{
			Actor = GetWorld()->SpawnActor<AGIShipActor>();
			if (!Actor) continue;
			Actor->Setup(*Ship);
		}
		Actor->Sync(*Ship, Alpha, CanSee(*Ship));
	}
	for (auto It = ShipActors.CreateIterator(); It; ++It)
	{
		if (Alive.Contains(It.Key())) continue;
		if (It.Value()) It.Value()->Destroy();
		It.RemoveCurrent();
	}
}

// Los asteroides encogen al agotarse.
void AGIGameMode::SyncAsteroids()
{
	int32 Index = 0;
	for (const gi::Asteroid& Rock : Sim->asteroids)
	{
		const double Amount = Rock.res / Rock.max;
		if (FMath::Abs(Amount - RockAmount[Index]) > 0.01 || (Amount <= 0 && RockAmount[Index] > 0))
		{
			RockAmount[Index] = Amount;
			Rocks[Index]->SetWorldScale3D(FVector(1.0, 0.75 + 0.06 * Rock.variant, 0.85) * (Rock.radius * (1 + Amount)));
			Rocks[Index]->SetVisibility(Amount > 0);
		}
		Index++;
	}
}

// Disparos y explosiones provisionales con líneas de depuración; los sustituirá Niagara.
void AGIGameMode::DrawEffects(double DeltaSeconds)
{
	const UWorld* World = GetWorld();
	for (const gi::Shot& Shot : Sim->shots)
	{
		const bool bHeavy = Shot.kind == gi::WeaponKind::Heavy;
		const FVector Pos = GIToWorld(Shot.pos);
		const FVector Tail = GIToWorld(Shot.vel) * (bHeavy ? 0.05 : 0.025);
		DrawDebugLine(World, Pos - Tail, Pos, GIFactionColor(Shot.faction).ToFColor(true), false, -1.f, 0, bHeavy ? 120.f : 45.f);
	}
	for (const gi::Ship* Ship : Sim->ships)
	{
		if (Ship->mining && Ship->order.asteroid && CanSee(*Ship))
			DrawDebugLine(World, GIToWorld(Ship->pos), GIToWorld(Ship->order.asteroid->pos), FColor(255, 178, 92), false, -1.f, 0, 40.f);
	}
	for (FBeam& Beam : Beams)
	{
		Beam.Age += DeltaSeconds;
		DrawDebugLine(World, Beam.From, Beam.To, Beam.Color, false, -1.f, 0, static_cast<float>(300 * (1 - Beam.Age / BeamLife)) + 10.f);
	}
	for (FBlast& Blast : Blasts)
	{
		Blast.Age += DeltaSeconds;
		const double K = Blast.Age / BlastLife;
		const FColor Color = FLinearColor(1.0f, static_cast<float>(0.8 - 0.6 * K), 0.15f).ToFColor(true);
		FRandomStream Random(static_cast<int32>(Blast.Pos.X + Blast.Pos.Y));
		for (int32 i = 0; i < 28; i++)
		{
			const FVector Dir = Random.GetUnitVector();
			const double Speed = Random.FRandRange(0.6f, 2.2f) * Blast.Radius;
			DrawDebugLine(World, Blast.Pos + Dir * Speed * K, Blast.Pos + Dir * Speed * FMath::Min(1.0, K + 0.25), Color, false, -1.f, 0, static_cast<float>(Blast.Radius * 0.08 * (1 - K)) + 5.f);
		}
	}
	Beams.RemoveAll([](const FBeam& Beam) { return Beam.Age >= BeamLife; });
	Blasts.RemoveAll([](const FBlast& Blast) { return Blast.Age >= BlastLife; });
}
