// Cámara, selección y órdenes. Los controles son los mismos que en la versión web.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "Sim/GISim.h"

#include "GIPlayerController.generated.h"

class AGIGameMode;

enum class EGICommand : uint8 { None, Move, Attack, Guard, Rally };

UCLASS()
class AGIPlayerController : public APlayerController
{
	GENERATED_BODY()

public:
	AGIPlayerController();
	virtual void BeginPlay() override;
	virtual void PlayerTick(float DeltaTime) override;

	AGIGameMode* GetGIGameMode() const;

	// Posición y radio en pantalla de una esfera del mundo. Devuelve false si queda detrás de la cámara.
	bool ProjectSphere(const gi::Vec3& Pos, double Radius, FVector2D& OutScreen, double& OutRadius) const;

	// Estado que dibuja AGIHUD.
	TArray<gi::Ship*> Selected;
	gi::Ship* HoverShip = nullptr;
	gi::Asteroid* HoverRock = nullptr;
	EGICommand Command = EGICommand::None;
	gi::Formation Formation = gi::Formation::Delta;
	gi::Vec3 Marker;
	bool bBoxing = false;
	FVector2D BoxStart = FVector2D::ZeroVector;
	FVector2D Mouse = FVector2D::ZeroVector;
	gi::Faction MenuFaction = gi::Faction::Human;
	gi::Level MenuLevel = gi::Level::Normal;
	FString Notice;
	double NoticeTime = -99;

private:
	void TickMenu();
	void TickCamera(float DeltaTime, const FVector2D& MouseDelta);
	void TickMouse(const FVector2D& MouseDelta);
	void TickKeys();

	void Pick();
	void Select(const TArray<gi::Ship*>& List, bool bAdd);
	void SetCommand(EGICommand InCommand);
	void Build(int32 Index);
	void ClickSelect(bool bAdd);
	void BoxSelect(bool bAdd);
	void Issue(gi::Ship* Ship, gi::Asteroid* Rock, const gi::Vec3& Point, bool bAttack);
	void ConfirmCommand();
	void FocusSelection();
	void ToggleTactical();
	void Say(const FString& Text);

	bool IsMine(const gi::Ship* Ship) const;
	bool IsShiftDown() const;
	std::vector<gi::Ship*> SelectedList() const;
	gi::Vec3 SelectionCenter() const;
	gi::Vec3 GroundPoint(double Height) const;

	gi::Vec3 Focus, FocusGoal;
	double Yaw = 0.6, Pitch = 0.42, Dist = 900, DistGoal = 460;
	bool bFollow = false, bTactical = false;
	double SavedDist = 460, SavedPitch = 0.42;
	bool bRightMoved = false, bLifted = false;
	FVector2D RightStart = FVector2D::ZeroVector;
	double LiftHeight = 0;
	int32 LastClickId = -1;
	double LastClickTime = -99;
	TArray<gi::Ship*> Groups[9];
};
