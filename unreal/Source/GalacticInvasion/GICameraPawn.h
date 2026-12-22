#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"

#include "GICameraPawn.generated.h"

class UCameraComponent;

// Solo sostiene la cámara; la mueve AGIPlayerController.
UCLASS()
class AGICameraPawn : public APawn
{
	GENERATED_BODY()

public:
	AGICameraPawn();

private:
	UPROPERTY()
	TObjectPtr<UCameraComponent> Camera;
};
