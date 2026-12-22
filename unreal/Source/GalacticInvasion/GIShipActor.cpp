#include "GIShipActor.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GICoords.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
enum class EPartMesh { Cube, Sphere, Cylinder, Cone };
enum class EPartColor { Hull, Accent, Dark, Light };

// Posición y tamaño en radios de la nave: X delante, Y derecha, Z arriba.
struct FPart
{
	EPartMesh Mesh;
	EPartColor Color;
	FVector Pos;
	FVector Size;
};

using M = EPartMesh;
using C = EPartColor;

TArray<FPart> HumanParts(gi::ShipType Type)
{
	switch (Type)
	{
	case gi::ShipType::Fighter:
		return {
			{M::Cone, C::Hull, {0.45, 0, 0}, {1.1, 0.38, 0.26}},
			{M::Cube, C::Hull, {-0.3, 0, 0}, {0.7, 0.4, 0.26}},
			{M::Cube, C::Accent, {-0.35, 0, 0}, {0.5, 1.9, 0.05}},
			{M::Cylinder, C::Light, {-0.68, 0, 0}, {0.1, 0.24, 0.24}}};
	case gi::ShipType::Corvette:
		return {
			{M::Cube, C::Hull, {0, 0, 0}, {1.6, 0.5, 0.34}},
			{M::Cone, C::Hull, {0.95, 0, 0}, {0.4, 0.5, 0.34}},
			{M::Cube, C::Accent, {-0.2, 0.42, 0}, {1.0, 0.3, 0.2}},
			{M::Cube, C::Accent, {-0.2, -0.42, 0}, {1.0, 0.3, 0.2}},
			{M::Cylinder, C::Dark, {0.2, 0, 0.24}, {0.5, 0.2, 0.2}},
			{M::Cylinder, C::Light, {-0.72, 0.42, 0}, {0.1, 0.18, 0.18}},
			{M::Cylinder, C::Light, {-0.72, -0.42, 0}, {0.1, 0.18, 0.18}}};
	case gi::ShipType::Collector:
		return {
			{M::Cube, C::Hull, {-0.1, 0, 0}, {1.2, 0.7, 0.5}},
			{M::Cylinder, C::Dark, {0.7, 0, -0.05}, {0.5, 0.7, 0.55}},
			{M::Sphere, C::Accent, {-0.25, 0, 0.32}, {0.7, 0.6, 0.45}},
			{M::Cylinder, C::Light, {0.96, 0, -0.05}, {0.03, 0.4, 0.3}}};
	case gi::ShipType::Frigate:
		return {
			{M::Cube, C::Hull, {0, 0, 0}, {1.8, 0.36, 0.3}},
			{M::Cube, C::Accent, {0.1, 0.24, 0}, {1.1, 0.12, 0.38}},
			{M::Cube, C::Accent, {0.1, -0.24, 0}, {1.1, 0.12, 0.38}},
			{M::Cube, C::Dark, {-0.45, 0, 0.24}, {0.4, 0.2, 0.2}},
			{M::Cylinder, C::Dark, {0.75, 0, 0}, {0.7, 0.12, 0.12}},
			{M::Cube, C::Dark, {-0.8, 0, 0}, {0.3, 0.46, 0.36}},
			{M::Cylinder, C::Light, {-0.97, 0, 0}, {0.06, 0.3, 0.24}}};
	case gi::ShipType::Destroyer:
		return {
			{M::Cube, C::Hull, {-0.1, 0, 0}, {1.7, 0.34, 0.26}},
			{M::Cube, C::Hull, {0.75, 0.16, 0}, {0.5, 0.1, 0.16}},
			{M::Cube, C::Hull, {0.75, -0.16, 0}, {0.5, 0.1, 0.16}},
			{M::Cylinder, C::Light, {0.72, 0, 0}, {0.4, 0.08, 0.08}},
			{M::Cube, C::Accent, {0, 0, -0.14}, {1.2, 0.5, 0.08}},
			{M::Cube, C::Dark, {-0.4, 0, 0.2}, {0.5, 0.2, 0.22}},
			{M::Cube, C::Dark, {-0.88, 0, 0}, {0.24, 0.5, 0.34}},
			{M::Cylinder, C::Light, {-1.02, 0, 0}, {0.06, 0.34, 0.2}}};
	default:
		return {
			{M::Cube, C::Hull, {0, 0, 0}, {1.7, 0.34, 0.3}},
			{M::Cube, C::Hull, {0.92, 0, 0}, {0.3, 0.22, 0.2}},
			{M::Cube, C::Dark, {0.15, 0, -0.2}, {0.7, 0.5, 0.14}},
			{M::Cube, C::Light, {0.505, 0, -0.2}, {0.01, 0.4, 0.06}},
			{M::Cube, C::Dark, {-0.4, 0, 0.24}, {0.3, 0.16, 0.22}},
			{M::Cube, C::Accent, {-0.1, 0, 0}, {0.2, 0.1, 1.3}},
			{M::Cube, C::Accent, {-0.1, 0, 0}, {0.2, 1.3, 0.1}},
			{M::Cube, C::Dark, {-0.82, 0, 0}, {0.26, 0.44, 0.36}},
			{M::Cylinder, C::Light, {-0.97, 0, 0}, {0.06, 0.34, 0.26}}};
	}
}

// Los alienígenas comparten silueta: cuerpo ovalado con púas, más numerosas cuanto mayor es la nave.
TArray<FPart> AlienParts(gi::ShipType Type)
{
	TArray<FPart> Parts = {
		{M::Sphere, C::Hull, {0, 0, 0}, {1.5, 0.75, 0.5}},
		{M::Sphere, C::Accent, {0.45, 0, 0.12}, {0.5, 0.4, 0.3}},
		{M::Sphere, C::Light, {-0.68, 0, 0}, {0.2, 0.26, 0.2}},
		{M::Cone, C::Dark, {0.65, 0.3, 0}, {0.8, 0.14, 0.14}},
		{M::Cone, C::Dark, {0.65, -0.3, 0}, {0.8, 0.14, 0.14}}};
	if (Type == gi::ShipType::Collector) Parts.Add({M::Sphere, C::Accent, {-0.1, 0, -0.25}, {0.9, 0.8, 0.5}});
	if (Type == gi::ShipType::Frigate || Type == gi::ShipType::Destroyer || Type == gi::ShipType::Mothership)
	{
		Parts.Add({M::Cone, C::Dark, {0.3, 0.5, 0.05}, {1.0, 0.16, 0.16}});
		Parts.Add({M::Cone, C::Dark, {0.3, -0.5, 0.05}, {1.0, 0.16, 0.16}});
		Parts.Add({M::Sphere, C::Accent, {-0.3, 0, 0.22}, {0.7, 0.5, 0.3}});
	}
	if (Type == gi::ShipType::Destroyer) Parts.Add({M::Sphere, C::Light, {0.72, 0, 0}, {0.2, 0.2, 0.2}});
	if (Type == gi::ShipType::Mothership)
	{
		Parts.Add({M::Sphere, C::Hull, {-0.2, 0.45, -0.1}, {0.9, 0.5, 0.4}});
		Parts.Add({M::Sphere, C::Hull, {-0.2, -0.45, -0.1}, {0.9, 0.5, 0.4}});
	}
	return Parts;
}

const TCHAR* MeshPath(EPartMesh Mesh)
{
	switch (Mesh)
	{
	case EPartMesh::Sphere: return TEXT("/Engine/BasicShapes/Sphere.Sphere");
	case EPartMesh::Cylinder: return TEXT("/Engine/BasicShapes/Cylinder.Cylinder");
	case EPartMesh::Cone: return TEXT("/Engine/BasicShapes/Cone.Cone");
	default: return TEXT("/Engine/BasicShapes/Cube.Cube");
	}
}

FLinearColor PartColor(EPartColor Color, gi::Faction Faction)
{
	const bool bHuman = Faction == gi::Faction::Human;
	switch (Color)
	{
	case EPartColor::Hull: return bHuman ? FLinearColor(0.42f, 0.46f, 0.52f) : FLinearColor(0.16f, 0.2f, 0.12f);
	case EPartColor::Accent: return GIFactionColor(Faction) * 0.6f;
	case EPartColor::Dark: return bHuman ? FLinearColor(0.08f, 0.09f, 0.11f) : FLinearColor(0.1f, 0.05f, 0.12f);
	default: return bHuman ? FLinearColor(0.7f, 0.95f, 1.0f) : FLinearColor(0.85f, 1.0f, 0.5f);
	}
}

FQuat ShipRotation(const gi::Ship& Ship)
{
	return FRotationMatrix::MakeFromXZ(GIToDir(Ship.fwd), GIToDir(Ship.quat.rotate(gi::kUp))).ToQuat();
}
} // namespace

AGIShipActor::AGIShipActor()
{
	PrimaryActorTick.bCanEverTick = false;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Hull = CreateDefaultSubobject<USceneComponent>(TEXT("Hull"));
	Hull->SetupAttachment(RootComponent);
}

void AGIShipActor::Setup(const gi::Ship& Ship)
{
	UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	const TArray<FPart> Parts = Ship.faction == gi::Faction::Human ? HumanParts(Ship.type) : AlienParts(Ship.type);
	for (const FPart& Part : Parts)
	{
		UStaticMeshComponent* Mesh = NewObject<UStaticMeshComponent>(this);
		Mesh->SetupAttachment(Hull);
		Mesh->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, MeshPath(Part.Mesh)));
		Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

		// Las formas básicas miden 100 cm. Cilindro y cono apuntan hacia Z: se tumban hacia delante.
		const FVector Size = Part.Size * Ship.radius;
		const bool bAlongZ = Part.Mesh == EPartMesh::Cylinder || Part.Mesh == EPartMesh::Cone;
		Mesh->SetRelativeLocation(Part.Pos * Ship.radius * GIUnitScale);
		Mesh->SetRelativeRotation(bAlongZ ? FRotator(-90, 0, 0) : FRotator::ZeroRotator);
		Mesh->SetRelativeScale3D(bAlongZ ? FVector(Size.Z, Size.Y, Size.X) : Size);

		if (Base)
		{
			UMaterialInstanceDynamic* Material = UMaterialInstanceDynamic::Create(Base, this);
			Material->SetVectorParameterValue(TEXT("Color"), PartColor(Part.Color, Ship.faction));
			Mesh->SetMaterial(0, Material);
		}
		Mesh->RegisterComponent();
	}
	Capture(Ship);
	Sync(Ship, 1, true);
}

void AGIShipActor::Capture(const gi::Ship& Ship)
{
	PrevLocation = GIToWorld(Ship.pos);
	PrevRotation = ShipRotation(Ship);
}

void AGIShipActor::Sync(const gi::Ship& Ship, double Alpha, bool bVisible)
{
	SetActorHiddenInGame(!bVisible);
	SetActorLocationAndRotation(
		FMath::Lerp(PrevLocation, GIToWorld(Ship.pos), Alpha),
		FQuat::Slerp(PrevRotation, ShipRotation(Ship), Alpha));
	// Las naves pequeñas se inclinan más hacia el lado del giro.
	const double Tilt = Ship.def->size == gi::ShipSize::S ? 1.0 : Ship.def->size == gi::ShipSize::M ? 0.5 : 0.12;
	Hull->SetRelativeRotation(FRotator(0, 0, FMath::RadiansToDegrees(Ship.bank * Tilt)));
}
