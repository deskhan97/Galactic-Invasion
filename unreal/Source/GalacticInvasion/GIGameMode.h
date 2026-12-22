// Dueño de la partida: avanza la simulación a paso fijo y mantiene la escena al día.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "Sim/GISim.h"
#include "Templates/UniquePtr.h"

#include "GIGameMode.generated.h"

class AGIShipActor;
class UStaticMeshComponent;

UCLASS()
class AGIGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AGIGameMode();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	// Empieza una partida nueva. Invalida todos los punteros a naves de la anterior.
	void NewMatch(gi::Faction InPlayer, gi::Level Level);
	void EndMatch();

	gi::Sim* GetSim() const { return Sim.Get(); }
	gi::Faction GetPlayer() const { return Player; }
	bool CanSee(const gi::Ship& Ship) const { return Ship.seenBy(Player); }

	bool bSimPaused = false;

private:
	struct FBeam { FVector From, To; FColor Color; double Age; };
	struct FBlast { FVector Pos; double Radius; double Age; };

	void BuildSky();
	void HandleEvents();
	void SyncShips(double Alpha);
	void SyncAsteroids();
	void DrawEffects(double DeltaSeconds);

	UPROPERTY()
	TMap<int32, TObjectPtr<AGIShipActor>> ShipActors;

	UPROPERTY()
	TArray<TObjectPtr<UStaticMeshComponent>> Rocks;

	TUniquePtr<gi::Sim> Sim;
	gi::Faction Player = gi::Faction::Human;
	double Accumulator = 0;
	TArray<double> RockAmount;
	TArray<FBeam> Beams;
	TArray<FBlast> Blasts;
};
