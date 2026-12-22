#include "GIPlayerController.h"

#include "Engine/World.h"
#include "GICoords.h"
#include "GIGameMode.h"
#include "GIHUD.h"
#include "GameFramework/Pawn.h"
#include "InputCoreTypes.h"

AGIPlayerController::AGIPlayerController()
{
	bShowMouseCursor = true;
}

void AGIPlayerController::BeginPlay()
{
	Super::BeginPlay();
	FInputModeGameAndUI Mode;
	Mode.SetHideCursorDuringCapture(false);
	SetInputMode(Mode);
}

AGIGameMode* AGIPlayerController::GetGIGameMode() const
{
	return GetWorld() ? GetWorld()->GetAuthGameMode<AGIGameMode>() : nullptr;
}

bool AGIPlayerController::IsMine(const gi::Ship* Ship) const
{
	return Ship && !Ship->dead && Ship->faction == GetGIGameMode()->GetPlayer();
}

bool AGIPlayerController::IsShiftDown() const
{
	return IsInputKeyDown(EKeys::LeftShift) || IsInputKeyDown(EKeys::RightShift);
}

void AGIPlayerController::Say(const FString& Text)
{
	Notice = Text;
	NoticeTime = GetWorld()->GetTimeSeconds();
}

void AGIPlayerController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	AGIGameMode* Game = GetGIGameMode();
	if (!Game) return;

	const FVector2D OldMouse = Mouse;
	float X = 0, Y = 0;
	if (GetMousePosition(X, Y)) Mouse = FVector2D(X, Y);

	if (!Game->GetSim()) { TickMenu(); return; }
	if (Game->GetSim()->winner && WasInputKeyJustPressed(EKeys::Enter))
	{
		Selected.Empty();
		HoverShip = nullptr;
		HoverRock = nullptr;
		Game->EndMatch();
		return;
	}

	Selected.RemoveAll([](const gi::Ship* Ship) { return Ship->dead; });
	if (Selected.IsEmpty() && Command != EGICommand::Rally) Command = EGICommand::None;
	TickCamera(DeltaTime, Mouse - OldMouse);
	Pick();
	TickKeys();
	TickMouse(Mouse - OldMouse);
}

void AGIPlayerController::TickMenu()
{
	if (WasInputKeyJustPressed(EKeys::One)) MenuFaction = gi::Faction::Human;
	if (WasInputKeyJustPressed(EKeys::Two)) MenuFaction = gi::Faction::Alien;
	if (WasInputKeyJustPressed(EKeys::Three)) MenuLevel = gi::Level::Easy;
	if (WasInputKeyJustPressed(EKeys::Four)) MenuLevel = gi::Level::Normal;
	if (WasInputKeyJustPressed(EKeys::Five)) MenuLevel = gi::Level::Hard;
	if (!WasInputKeyJustPressed(EKeys::Enter)) return;

	AGIGameMode* Game = GetGIGameMode();
	Selected.Empty();
	for (TArray<gi::Ship*>& Group : Groups) Group.Empty();
	Command = EGICommand::None;
	Notice.Empty();
	Game->NewMatch(MenuFaction, MenuLevel);
	gi::Ship* Mother = Game->GetSim()->team(MenuFaction).mother;
	Selected.Add(Mother);
	Focus = FocusGoal = Mother->pos + Mother->fwd * 60;
	Yaw = Mother->fwd.x > 0 ? -2.2 : 2.2;
	Pitch = 0.4;
	Dist = 900;
	DistGoal = 460;
	bFollow = bTactical = false;
}

// ---------- Cámara ----------
void AGIPlayerController::TickCamera(float DeltaTime, const FVector2D& MouseDelta)
{
	if (IsInputKeyDown(EKeys::RightMouseButton))
	{
		Yaw -= MouseDelta.X * 0.005;
		Pitch = FMath::Clamp(Pitch + MouseDelta.Y * 0.005, -1.45, 1.5);
	}
	const double Zoom = (WasInputKeyJustPressed(EKeys::MouseScrollDown) ? 1 : 0) - (WasInputKeyJustPressed(EKeys::MouseScrollUp) ? 1 : 0);
	if (Zoom != 0)
	{
		DistGoal = FMath::Clamp(DistGoal * FMath::Exp(Zoom * 0.16), 28.0, 5200.0);
		if (DistGoal < 2000) bTactical = false;
	}

	// Ejes horizontales de la cámara en la simulación: `Back` va del foco a la cámara.
	const gi::Vec3 Back(FMath::Sin(Yaw), 0, FMath::Cos(Yaw));
	const gi::Vec3 Right = gi::kUp.cross(Back);
	const auto Axis = [this](const FKey& Plus, const FKey& Plus2, const FKey& Minus, const FKey& Minus2)
	{
		return (IsInputKeyDown(Plus) || IsInputKeyDown(Plus2) ? 1.0 : 0.0) - (IsInputKeyDown(Minus) || IsInputKeyDown(Minus2) ? 1.0 : 0.0);
	};
	gi::Vec3 Pan = Right * Axis(EKeys::D, EKeys::Right, EKeys::A, EKeys::Left) + Back * Axis(EKeys::S, EKeys::Down, EKeys::W, EKeys::Up);
	if (Pan.lengthSq() > 0)
	{
		bFollow = false;
		FocusGoal += Pan.withLength(Dist * DeltaTime * 1.1);
	}
	if (IsInputKeyDown(EKeys::MiddleMouseButton))
	{
		int32 Width = 1, Height = 1;
		GetViewportSize(Width, Height);
		const double Scale = 1.5 * Dist / FMath::Max(1, Width);
		bFollow = false;
		FocusGoal += Right * (-MouseDelta.X * Scale) + Back * (-MouseDelta.Y * Scale);
	}
	if (bFollow)
	{
		if (Selected.IsEmpty()) bFollow = false;
		else FocusGoal = SelectionCenter();
	}
	const double Flat = FMath::Sqrt(FocusGoal.x * FocusGoal.x + FocusGoal.z * FocusGoal.z);
	const double Limit = gi::kMapHalf * 1.1;
	if (Flat > Limit) { FocusGoal.x *= Limit / Flat; FocusGoal.z *= Limit / Flat; }

	Focus = Focus.lerp(FocusGoal, 1 - FMath::Exp(-DeltaTime * 9.0));
	Dist += (DistGoal - Dist) * (1 - FMath::Exp(-DeltaTime * 7.0));
	const double Cos = FMath::Cos(Pitch);
	const gi::Vec3 Offset = gi::Vec3(Back.x * Cos, FMath::Sin(Pitch), Back.z * Cos) * Dist;
	if (APawn* CameraPawn = GetPawn())
	{
		const FRotator Rotation = GIToDir(Offset * -1).Rotation();
		CameraPawn->SetActorLocationAndRotation(GIToWorld(Focus + Offset), Rotation);
		SetControlRotation(Rotation);
	}
}

void AGIPlayerController::FocusSelection()
{
	if (Selected.IsEmpty()) return;
	const gi::Vec3 Center = SelectionCenter();
	double Radius = 0;
	for (const gi::Ship* Ship : Selected) Radius = FMath::Max(Radius, Ship->pos.dist(Center) + Ship->radius);
	bTactical = false;
	bFollow = true;
	FocusGoal = Center;
	DistGoal = FMath::Clamp(Radius * 3.4, 70.0, 1500.0);
}

void AGIPlayerController::ToggleTactical()
{
	bTactical = !bTactical;
	if (bTactical)
	{
		SavedDist = DistGoal;
		SavedPitch = Pitch;
		DistGoal = 3600;
		Pitch = FMath::Max(Pitch, 0.85);
		return;
	}
	DistGoal = SavedDist;
	Pitch = SavedPitch;
	if (!Selected.IsEmpty()) FocusGoal = SelectionCenter();
}

// ---------- Proyección ----------
bool AGIPlayerController::ProjectSphere(const gi::Vec3& Pos, double Radius, FVector2D& OutScreen, double& OutRadius) const
{
	FVector CameraPos;
	FRotator CameraRot;
	GetPlayerViewPoint(CameraPos, CameraRot);
	const FVector World = GIToWorld(Pos);
	if (FVector::DotProduct(World - CameraPos, CameraRot.Vector()) < 100) return false;
	FVector2D Edge;
	const FVector Side = FRotationMatrix(CameraRot).GetScaledAxis(EAxis::Y) * Radius * GIUnitScale;
	if (!ProjectWorldLocationToScreen(World, OutScreen) || !ProjectWorldLocationToScreen(World + Side, Edge)) return false;
	OutRadius = FVector2D::Distance(OutScreen, Edge);
	return true;
}

// Punto bajo el cursor sobre el plano horizontal a esa altura.
gi::Vec3 AGIPlayerController::GroundPoint(double Height) const
{
	FVector Origin, Dir;
	if (!DeprojectScreenPositionToWorld(static_cast<float>(Mouse.X), static_cast<float>(Mouse.Y), Origin, Dir)) return gi::Vec3(Focus.x, Height, Focus.z);
	const double Limit = FMath::Max(1500.0, Dist * 4) * GIUnitScale;
	const double Z = Height * GIUnitScale;
	const double T = FMath::Abs(Dir.Z) > 1e-6 ? (Z - Origin.Z) / Dir.Z : -1;
	if (T > 0 && T < Limit) return GIToSim(Origin + Dir * T);
	// El cursor apunta al horizonte: se elige un punto lejano en esa dirección.
	const FVector Far = GIToWorld(Focus) + FVector(Dir.X, Dir.Y, 0).GetSafeNormal() * Limit * 0.6;
	return GIToSim(FVector(Far.X, Far.Y, Z));
}

void AGIPlayerController::Pick()
{
	AGIGameMode* Game = GetGIGameMode();
	HoverShip = nullptr;
	HoverRock = nullptr;
	double Best = 1;
	FVector2D Screen;
	double Radius = 0;
	for (gi::Ship* Ship : Game->GetSim()->ships)
	{
		if (!Game->CanSee(*Ship) || !ProjectSphere(Ship->pos, Ship->radius, Screen, Radius)) continue;
		const double Reach = FMath::Max(12.0, Radius * (Ship->mother ? 0.6 : 0.85));
		const double Score = FVector2D::Distance(Screen, Mouse) / Reach + (Ship->mother ? 0.3 : 0);
		if (Score < Best) { Best = Score; HoverShip = Ship; }
	}
	if (HoverShip) return;
	for (gi::Asteroid& Rock : Game->GetSim()->asteroids)
	{
		if (Rock.res <= 0 || !ProjectSphere(Rock.pos, Rock.radius, Screen, Radius)) continue;
		const double Score = FVector2D::Distance(Screen, Mouse) / FMath::Max(10.0, Radius);
		if (Score < Best) { Best = Score; HoverRock = &Rock; }
	}
}

// ---------- Selección ----------
std::vector<gi::Ship*> AGIPlayerController::SelectedList() const
{
	return std::vector<gi::Ship*>(Selected.GetData(), Selected.GetData() + Selected.Num());
}

gi::Vec3 AGIPlayerController::SelectionCenter() const
{
	gi::Vec3 Sum;
	for (const gi::Ship* Ship : Selected) Sum += Ship->pos;
	return Sum.over(FMath::Max(1, Selected.Num()));
}

void AGIPlayerController::Select(const TArray<gi::Ship*>& List, bool bAdd)
{
	if (!bAdd) Selected.Empty();
	for (gi::Ship* Ship : List) if (IsMine(Ship)) Selected.AddUnique(Ship);
	bFollow = false;
	Command = EGICommand::None;
}

void AGIPlayerController::ClickSelect(bool bAdd)
{
	if (!IsMine(HoverShip))
	{
		if (!bAdd) Select({}, false);
		return;
	}
	const double Now = GetWorld()->GetTimeSeconds();
	if (LastClickId == HoverShip->id && Now - LastClickTime < 0.35)
	{
		// Doble clic: todas las del mismo tipo en pantalla.
		int32 Width = 0, Height = 0;
		GetViewportSize(Width, Height);
		TArray<gi::Ship*> Same;
		FVector2D Screen;
		double Radius = 0;
		for (gi::Ship* Ship : GetGIGameMode()->GetSim()->ships)
			if (IsMine(Ship) && Ship->type == HoverShip->type && ProjectSphere(Ship->pos, Ship->radius, Screen, Radius)
				&& Screen.X > 0 && Screen.Y > 0 && Screen.X < Width && Screen.Y < Height) Same.Add(Ship);
		Select(Same, bAdd);
	}
	else if (bAdd && Selected.Contains(HoverShip)) Selected.Remove(HoverShip);
	else Select({HoverShip}, bAdd);
	LastClickId = HoverShip->id;
	LastClickTime = Now;
}

// El recuadro da prioridad a las naves de combate y deja fuera la nodriza si hay otras.
void AGIPlayerController::BoxSelect(bool bAdd)
{
	const FVector2D Min(FMath::Min(BoxStart.X, Mouse.X), FMath::Min(BoxStart.Y, Mouse.Y));
	const FVector2D Max(FMath::Max(BoxStart.X, Mouse.X), FMath::Max(BoxStart.Y, Mouse.Y));
	TArray<gi::Ship*> List;
	FVector2D Screen;
	double Radius = 0;
	for (gi::Ship* Ship : GetGIGameMode()->GetSim()->ships)
		if (IsMine(Ship) && ProjectSphere(Ship->pos, Ship->radius, Screen, Radius)
			&& Screen.X > Min.X && Screen.Y > Min.Y && Screen.X < Max.X && Screen.Y < Max.Y) List.Add(Ship);
	if (List.ContainsByPredicate([](const gi::Ship* Ship) { return !Ship->mother; })) List.RemoveAll([](const gi::Ship* Ship) { return Ship->mother; });
	if (List.ContainsByPredicate([](const gi::Ship* Ship) { return Ship->armed(); })) List.RemoveAll([](const gi::Ship* Ship) { return !Ship->armed(); });
	Select(List, bAdd);
}

// ---------- Órdenes ----------
void AGIPlayerController::SetCommand(EGICommand InCommand)
{
	Command = InCommand == Command ? EGICommand::None : InCommand;
	if (Command != EGICommand::Rally && Selected.IsEmpty()) Command = EGICommand::None;
	bLifted = false;
	if (Command == EGICommand::None) return;
	LiftHeight = Command == EGICommand::Rally ? GetGIGameMode()->GetSim()->team(GetGIGameMode()->GetPlayer()).mother->pos.y : SelectionCenter().y;
	Marker = GroundPoint(LiftHeight);
}

void AGIPlayerController::Issue(gi::Ship* Ship, gi::Asteroid* Rock, const gi::Vec3& Point, bool bAttack)
{
	if (Selected.IsEmpty()) return;
	gi::Sim& Sim = *GetGIGameMode()->GetSim();
	const std::vector<gi::Ship*> List = SelectedList();
	const bool bCollectors = Selected.ContainsByPredicate([](const gi::Ship* S) { return S->type == gi::ShipType::Collector; });
	if (Rock && bCollectors) { Sim.orderMine(List, Rock); return; }
	if (Ship && !IsMine(Ship)) { Sim.orderAttack(List, Ship); return; }
	if (Ship && !bAttack)
	{
		if (Ship->mother) Sim.orderDock(List);
		Sim.orderGuard(List, Ship);
		return;
	}
	Sim.orderMove(List, Point, bAttack, Formation);
}

void AGIPlayerController::ConfirmCommand()
{
	gi::Sim& Sim = *GetGIGameMode()->GetSim();
	switch (Command)
	{
	case EGICommand::Move: Sim.orderMove(SelectedList(), Marker, false, Formation); break;
	case EGICommand::Attack: Issue(HoverShip && !IsMine(HoverShip) && !bLifted ? HoverShip : nullptr, nullptr, Marker, true); break;
	case EGICommand::Guard:
		if (!IsMine(HoverShip)) return;
		Issue(HoverShip, nullptr, Marker, false);
		break;
	case EGICommand::Rally: Sim.team(GetGIGameMode()->GetPlayer()).rally = Marker; break;
	default: break;
	}
	Command = EGICommand::None;
}

void AGIPlayerController::Build(int32 Index)
{
	AGIGameMode* Game = GetGIGameMode();
	switch (Game->GetSim()->build(Game->GetPlayer(), gi::kBuildOrder[static_cast<size_t>(Index)]))
	{
	case gi::BuildResult::NoOre: Say(TEXT("Falta mineral")); break;
	case gi::BuildResult::QueueFull: Say(TEXT("Cola llena")); break;
	case gi::BuildResult::FleetFull: Say(TEXT("Flota al máximo")); break;
	default: break;
	}
}

// ---------- Entrada ----------
void AGIPlayerController::TickMouse(const FVector2D& MouseDelta)
{
	const AGIHUD* Hud = GetHUD<AGIHUD>();
	const int32 Row = Hud ? Hud->BuildRowAt(Mouse) : -1;

	if (Command != EGICommand::None && Command != EGICommand::Guard)
	{
		// Con Mayús, el ratón cambia la altura y el punto horizontal queda fijo.
		if (IsShiftDown())
		{
			bLifted = true;
			LiftHeight = FMath::Clamp(LiftHeight - MouseDelta.Y * Dist * 0.0022, -gi::kMaxHeight, gi::kMaxHeight);
			Marker.y = LiftHeight;
		}
		else if (!bLifted || MouseDelta.SizeSquared() > 0)
		{
			bLifted = false;
			Marker = GroundPoint(LiftHeight);
		}
	}

	if (WasInputKeyJustPressed(EKeys::LeftMouseButton))
	{
		if (Row >= 0) Build(Row);
		else if (Command != EGICommand::None) ConfirmCommand();
		else { bBoxing = true; BoxStart = Mouse; }
	}
	if (bBoxing && !IsInputKeyDown(EKeys::LeftMouseButton))
	{
		bBoxing = false;
		if (FVector2D::Distance(BoxStart, Mouse) > 5) BoxSelect(IsShiftDown());
		else ClickSelect(IsShiftDown());
	}

	if (WasInputKeyJustPressed(EKeys::RightMouseButton)) { bRightMoved = false; RightStart = Mouse; }
	if (IsInputKeyDown(EKeys::RightMouseButton) && FVector2D::Distance(RightStart, Mouse) > 5) bRightMoved = true;
	if (!WasInputKeyJustReleased(EKeys::RightMouseButton) || bRightMoved) return;
	if (Row >= 0)
	{
		// Clic derecho en la lista: cancela la última de ese tipo.
		AGIGameMode* Game = GetGIGameMode();
		const std::vector<gi::ShipType>& Queue = Game->GetSim()->team(Game->GetPlayer()).queue;
		for (int32 i = static_cast<int32>(Queue.size()) - 1; i >= 0; i--)
			if (Queue[static_cast<size_t>(i)] == gi::kBuildOrder[static_cast<size_t>(Row)]) { Game->GetSim()->cancel(Game->GetPlayer(), i); break; }
	}
	else if (Command != EGICommand::None) Command = EGICommand::None;
	else if (!Selected.IsEmpty()) Issue(HoverShip, HoverRock, GroundPoint(SelectionCenter().y), false);
}

void AGIPlayerController::TickKeys()
{
	AGIGameMode* Game = GetGIGameMode();
	gi::Sim& Sim = *Game->GetSim();
	const FKey BuildKeys[] = {EKeys::Z, EKeys::X, EKeys::C, EKeys::V, EKeys::B};
	const FKey NumberKeys[] = {EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five, EKeys::Six, EKeys::Seven, EKeys::Eight, EKeys::Nine};
	for (int32 i = 0; i < static_cast<int32>(UE_ARRAY_COUNT(BuildKeys)); i++) if (WasInputKeyJustPressed(BuildKeys[i])) Build(i);

	const bool bAssign = IsShiftDown() || IsInputKeyDown(EKeys::LeftControl) || IsInputKeyDown(EKeys::RightControl);
	for (int32 i = 0; i < static_cast<int32>(UE_ARRAY_COUNT(NumberKeys)); i++)
	{
		if (!WasInputKeyJustPressed(NumberKeys[i])) continue;
		TArray<gi::Ship*>& Group = Groups[i];
		if (bAssign)
		{
			Group = Selected;
			Say(FString::Printf(TEXT("Grupo %d asignado"), i + 1));
			continue;
		}
		Group.RemoveAll([](const gi::Ship* Ship) { return Ship->dead; });
		if (Group.IsEmpty()) continue;
		if (Group == Selected) FocusSelection();
		else Select(Group, false);
	}

	if (WasInputKeyJustPressed(EKeys::SpaceBar)) ToggleTactical();
	if (WasInputKeyJustPressed(EKeys::F)) FocusSelection();
	if (WasInputKeyJustPressed(EKeys::M)) SetCommand(EGICommand::Move);
	if (WasInputKeyJustPressed(EKeys::Q)) SetCommand(EGICommand::Attack);
	if (WasInputKeyJustPressed(EKeys::G)) SetCommand(EGICommand::Guard);
	if (WasInputKeyJustPressed(EKeys::R)) SetCommand(EGICommand::Rally);
	if (WasInputKeyJustPressed(EKeys::H)) Sim.orderStop(SelectedList());
	if (WasInputKeyJustPressed(EKeys::T)) Formation = static_cast<gi::Formation>((static_cast<int32>(Formation) + 1) % 3);
	if (WasInputKeyJustPressed(EKeys::P)) Game->bSimPaused = !Game->bSimPaused;
	if (WasInputKeyJustPressed(EKeys::E))
	{
		TArray<gi::Ship*> Army;
		for (gi::Ship* Ship : Sim.ships) if (IsMine(Ship) && Ship->armed() && !Ship->mother) Army.Add(Ship);
		Select(Army, false);
	}
	if (WasInputKeyJustPressed(EKeys::N))
	{
		gi::Ship* Mother = Sim.team(Game->GetPlayer()).mother;
		if (!Mother->dead)
		{
			Select({Mother}, false);
			FocusGoal = Mother->pos;
			DistGoal = 460;
		}
	}
}
