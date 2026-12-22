// Aspecto de una nave. Solo dibuja: las reglas viven en Sim/.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Sim/GISim.h"

#include "GIShipActor.generated.h"

UCLASS()
class AGIShipActor : public AActor
{
	GENERATED_BODY()

public:
	AGIShipActor();

	// Construye el modelo provisional con formas básicas del motor.
	void Setup(const gi::Ship& Ship);

	// Guarda el estado actual como punto de partida antes de avanzar la simulación.
	void Capture(const gi::Ship& Ship);

	// Coloca la nave entre el estado guardado y el actual.
	void Sync(const gi::Ship& Ship, double Alpha, bool bVisible);

private:
	UPROPERTY()
	TObjectPtr<USceneComponent> Hull;

	FVector PrevLocation = FVector::ZeroVector;
	FQuat PrevRotation = FQuat::Identity;
};
