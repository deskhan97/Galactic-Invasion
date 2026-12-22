// Interfaz provisional dibujada en 2D: recursos, construcción, selección y órdenes.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "Sim/GISim.h"

#include "GIHUD.generated.h"

class AGIGameMode;
class AGIPlayerController;

UCLASS()
class AGIHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;

	// Fila de la lista de construcción bajo ese punto de la pantalla, o -1.
	int32 BuildRowAt(const FVector2D& Point) const;

private:
	void DrawMenu(const AGIPlayerController& Input);
	void DrawShips(const AGIPlayerController& Input, const AGIGameMode& Game);
	void DrawOrders(const AGIPlayerController& Input, const AGIGameMode& Game);
	void DrawPanels(const AGIPlayerController& Input, const AGIGameMode& Game);
	void Label(const FString& Text, const FLinearColor& Color, double X, double Y, float Scale = 1.f, bool bCentered = false);
	void WorldLine(const AGIPlayerController& Input, const gi::Vec3& From, const gi::Vec3& To, const FLinearColor& Color);

	FVector2D View = FVector2D::ZeroVector;
};
