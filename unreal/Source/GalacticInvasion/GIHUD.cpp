#include "GIHUD.h"

#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/World.h"
#include "GICoords.h"
#include "GIGameMode.h"
#include "GIPlayerController.h"

namespace
{
constexpr double RowWidth = 270, RowHeight = 40, Margin = 14;
const FLinearColor White(0.93f, 0.9f, 0.86f);
const FLinearColor Dim(0.55f, 0.53f, 0.5f);
const FLinearColor Ore(1.0f, 0.45f, 0.11f);
const FLinearColor Red(1.0f, 0.15f, 0.07f);
const FLinearColor Panel(0.0f, 0.0f, 0.0f, 0.6f);
const TCHAR* KeyNames[] = {TEXT("Z"), TEXT("X"), TEXT("C"), TEXT("V"), TEXT("B")};
} // namespace

void AGIHUD::DrawHUD()
{
	Super::DrawHUD();
	const AGIPlayerController* Input = Cast<AGIPlayerController>(PlayerOwner);
	if (!Canvas || !Input) return;
	View = FVector2D(Canvas->ClipX, Canvas->ClipY);
	const AGIGameMode* Game = Input->GetGIGameMode();
	if (!Game) return;
	if (!Game->GetSim()) { DrawMenu(*Input); return; }
	DrawOrders(*Input, *Game);
	DrawShips(*Input, *Game);
	DrawPanels(*Input, *Game);
}

int32 AGIHUD::BuildRowAt(const FVector2D& Point) const
{
	const double Left = View.X - RowWidth - Margin;
	const double Top = View.Y - Margin - RowHeight * static_cast<double>(gi::kBuildOrder.size());
	if (Point.X < Left || Point.X > Left + RowWidth || Point.Y < Top) return -1;
	const int32 Row = FMath::FloorToInt32((Point.Y - Top) / RowHeight);
	return Row < static_cast<int32>(gi::kBuildOrder.size()) ? Row : -1;
}

void AGIHUD::Label(const FString& Text, const FLinearColor& Color, double X, double Y, float Scale, bool bCentered)
{
	UFont* Font = GEngine->GetMediumFont();
	float Width = 0, Height = 0;
	if (bCentered) GetTextSize(Text, Width, Height, Font, Scale);
	DrawText(Text, Color, static_cast<float>(X) - Width / 2, static_cast<float>(Y), Font, Scale);
}

void AGIHUD::WorldLine(const AGIPlayerController& Input, const gi::Vec3& From, const gi::Vec3& To, const FLinearColor& Color)
{
	FVector2D A, B;
	double Radius = 0;
	if (Input.ProjectSphere(From, 1, A, Radius) && Input.ProjectSphere(To, 1, B, Radius))
		DrawLine(static_cast<float>(A.X), static_cast<float>(A.Y), static_cast<float>(B.X), static_cast<float>(B.Y), Color, 1.5f);
}

void AGIHUD::DrawMenu(const AGIPlayerController& Input)
{
	const double X = View.X * 0.08, Y = View.Y * 0.2;
	const auto Option = [&](const TCHAR* Text, bool bOn, double Row) { Label(FString(bOn ? TEXT("> ") : TEXT("   ")) + Text, bOn ? White : Dim, X, Y + Row, 1.4f); };
	Label(TEXT("Galactic Invasion"), White, X, Y, 3.f);
	Label(TEXT("Extrae mineral, construye tu flota y destruye la nave nodriza enemiga."), Dim, X, Y + 70, 1.2f);
	Option(TEXT("1  Coalición Terrana"), Input.MenuFaction == gi::Faction::Human, 130);
	Option(TEXT("2  Enjambre Xyr"), Input.MenuFaction == gi::Faction::Alien, 160);
	Option(TEXT("3  Rival fácil"), Input.MenuLevel == gi::Level::Easy, 210);
	Option(TEXT("4  Rival normal"), Input.MenuLevel == gi::Level::Normal, 240);
	Option(TEXT("5  Rival difícil"), Input.MenuLevel == gi::Level::Hard, 270);
	Label(TEXT("Intro para empezar"), Ore, X, Y + 330, 1.6f);
}

void AGIHUD::DrawOrders(const AGIPlayerController& Input, const AGIGameMode& Game)
{
	const FLinearColor Mine = GIFactionColor(Game.GetPlayer());
	for (const gi::Ship* Ship : Input.Selected)
	{
		const gi::Order& Order = Ship->order;
		if (Order.type == gi::OrderType::Move) WorldLine(Input, Ship->pos, Order.dest, Mine.CopyWithNewOpacity(0.5f));
		else if (Order.type == gi::OrderType::AttackMove) WorldLine(Input, Ship->pos, Order.dest, Red.CopyWithNewOpacity(0.5f));
		else if (Order.type == gi::OrderType::Attack && Order.target) WorldLine(Input, Ship->pos, Order.target->pos, Red);
	}
	if (Input.Command == EGICommand::None || Input.Command == EGICommand::Guard) return;

	// Marcador de destino: línea desde la flota, altura y distancia.
	gi::Vec3 From;
	if (Input.Command == EGICommand::Rally) From = Game.GetSim()->team(Game.GetPlayer()).mother->pos;
	else
	{
		for (const gi::Ship* Ship : Input.Selected) From += Ship->pos;
		From = From.over(FMath::Max(1, Input.Selected.Num()));
	}
	const FLinearColor Color = Input.Command == EGICommand::Attack ? Red : Mine;
	const gi::Vec3 Foot(Input.Marker.x, From.y, Input.Marker.z);
	WorldLine(Input, From, Input.Marker, Color);
	WorldLine(Input, From, Foot, Color.CopyWithNewOpacity(0.4f));
	WorldLine(Input, Foot, Input.Marker, Color);
	FVector2D Screen;
	double Radius = 0;
	if (Input.ProjectSphere(Input.Marker, 1, Screen, Radius))
		Label(FString::Printf(TEXT("%.0f m   altura %+.0f"), From.dist(Input.Marker), Input.Marker.y - From.y), Color, Screen.X + 14, Screen.Y - 8);
}

void AGIHUD::DrawShips(const AGIPlayerController& Input, const AGIGameMode& Game)
{
	const gi::Sim& Sim = *Game.GetSim();
	FVector2D P;
	double R = 0;
	for (const gi::Ship* Ship : Sim.ships)
	{
		if (!Game.CanSee(*Ship) || !Input.ProjectSphere(Ship->pos, Ship->radius, P, R)) continue;
		if (P.X < -80 || P.Y < -80 || P.X > View.X + 80 || P.Y > View.Y + 80) continue;
		const bool bSelected = Input.Selected.Contains(Ship), bHover = Input.HoverShip == Ship;
		const FLinearColor Color = GIFactionColor(Ship->faction);
		// De lejos, un icono: mayor cuanto más grande es la nave.
		if (R < 7)
		{
			const float Icon = 5.f + 2.f * static_cast<float>(gi::idx(Ship->def->size)) + (Ship->mother ? 5.f : 0.f);
			DrawRect(bSelected ? White : Color, static_cast<float>(P.X) - Icon / 2, static_cast<float>(P.Y) - Icon / 2, Icon, Icon);
		}
		if (bSelected || bHover)
		{
			const double Q = FMath::Max(9.0, R * 0.85), Arm = FMath::Max(4.0, Q * 0.3);
			for (const double SX : {-1.0, 1.0})
			{
				for (const double SY : {-1.0, 1.0})
				{
					const float X = static_cast<float>(P.X + SX * Q), Y = static_cast<float>(P.Y + SY * Q);
					DrawLine(X, Y, X - static_cast<float>(SX * Arm), Y, bSelected ? White : Color, 1.5f);
					DrawLine(X, Y, X, Y - static_cast<float>(SY * Arm), bSelected ? White : Color, 1.5f);
				}
			}
		}
		if (bSelected || bHover || Sim.time - Ship->hitT < 3)
		{
			const float W = static_cast<float>(FMath::Clamp(R * 1.5, 16.0, 110.0)), K = static_cast<float>(Ship->hp / Ship->maxHp);
			const float X = static_cast<float>(P.X) - W / 2, Y = static_cast<float>(P.Y - FMath::Max(12.0, R * 0.85)) - 6;
			DrawRect(Panel, X - 1, Y - 1, W + 2, 5);
			DrawRect(K < 0.35f ? Red : Color, X, Y, W * K, 3);
			if (Ship->def->cargo > 0 && Ship->faction == Game.GetPlayer()) DrawRect(Ore, X, Y + 5, W * static_cast<float>(Ship->cargo / Ship->def->cargo), 2);
		}
		if (bHover) Label(GIName(*Ship->def), Color, P.X, P.Y + FMath::Max(12.0, R * 0.9) + 6, 1.f, true);
	}
	if (Input.HoverRock && Input.ProjectSphere(Input.HoverRock->pos, Input.HoverRock->radius, P, R))
		Label(FString::Printf(TEXT("Asteroide: %.0f de mineral"), Input.HoverRock->res), Ore, P.X, P.Y + R + 6, 1.f, true);
	if (Input.bBoxing && FVector2D::Distance(Input.BoxStart, Input.Mouse) > 5)
	{
		const FVector2D Size = Input.Mouse - Input.BoxStart;
		DrawRect(GIFactionColor(Game.GetPlayer()).CopyWithNewOpacity(0.15f),
			static_cast<float>(FMath::Min(Input.BoxStart.X, Input.Mouse.X)), static_cast<float>(FMath::Min(Input.BoxStart.Y, Input.Mouse.Y)),
			static_cast<float>(FMath::Abs(Size.X)), static_cast<float>(FMath::Abs(Size.Y)));
	}
}

void AGIHUD::DrawPanels(const AGIPlayerController& Input, const AGIGameMode& Game)
{
	gi::Sim& Sim = *Game.GetSim();
	const gi::Faction Player = Game.GetPlayer();
	const gi::Team& Team = Sim.team(Player);
	const int32 Seconds = static_cast<int32>(Sim.time);
	Label(FString::Printf(TEXT("Mineral %.0f"), Team.res), Ore, Margin, Margin, 1.4f);
	Label(FString::Printf(TEXT("Flota %d/%d"), Sim.pop(Player), gi::kPopCap), White, 190, Margin, 1.4f);
	Label(FString::Printf(TEXT("%d:%02d"), Seconds / 60, Seconds % 60), White, 340, Margin, 1.4f);

	const float Left = static_cast<float>(View.X - RowWidth - Margin);
	for (size_t i = 0; i < gi::kBuildOrder.size(); i++)
	{
		const gi::ShipType Type = gi::kBuildOrder[i];
		const gi::ShipDef& Def = gi::shipDef(Player, Type);
		const float Top = static_cast<float>(View.Y - Margin - RowHeight * static_cast<double>(gi::kBuildOrder.size() - i));
		DrawRect(Panel, Left, Top, static_cast<float>(RowWidth), static_cast<float>(RowHeight) - 3);
		int32 Queued = 0;
		for (gi::ShipType Item : Team.queue) if (Item == Type) Queued++;
		if (!Team.queue.empty() && Team.queue.front() == Type)
			DrawRect(GIFactionColor(Player), Left, Top + static_cast<float>(RowHeight) - 6, static_cast<float>(RowWidth * Team.progress), 3);
		Label(FString::Printf(TEXT("%s  %s"), KeyNames[i], *GIName(Def)) + (Queued ? FString::Printf(TEXT("  x%d"), Queued) : FString()), White, Left + 10, Top + 8);
		Label(FString::FromInt(Def.cost), Team.res >= Def.cost ? Ore : Red, Left + RowWidth - 50, Top + 8);
	}

	const double Bottom = View.Y - Margin;
	if (Input.Selected.Num() == 1)
	{
		const gi::Ship& Ship = *Input.Selected[0];
		Label(GIName(*Ship.def), White, Margin, Bottom - 78, 1.4f);
		Label(FString::Printf(TEXT("Casco %.0f/%.0f"), Ship.hp, Ship.maxHp), Dim, Margin, Bottom - 48);
	}
	else if (Input.Selected.Num() > 1) Label(FString::Printf(TEXT("%d naves"), Input.Selected.Num()), White, Margin, Bottom - 78, 1.4f);

	const TCHAR* Shape = Input.Formation == gi::Formation::Delta ? TEXT("delta") : Input.Formation == gi::Formation::Wall ? TEXT("muro") : TEXT("esfera");
	Label(FString::Printf(TEXT("M mover   Q atacar   G escoltar   H detener   T formación: %s   R reunión   E flota   N nodriza   F centrar   Espacio táctica   P pausa"), Shape), Dim, Margin, Bottom - 20);

	const TCHAR* Hint = nullptr;
	switch (Input.Command)
	{
	case EGICommand::Move: Hint = TEXT("Elige destino. Mantén Mayús y mueve el ratón para cambiar la altura"); break;
	case EGICommand::Attack: Hint = TEXT("Ataque: elige un enemigo o un punto al que avanzar combatiendo"); break;
	case EGICommand::Guard: Hint = TEXT("Escolta: elige una nave propia"); break;
	case EGICommand::Rally: Hint = TEXT("Elige dónde se reunirán las naves nuevas"); break;
	default: break;
	}
	if (Hint) Label(Hint, White, View.X / 2, Bottom - 130, 1.2f, true);
	if (GetWorld()->GetTimeSeconds() - Input.NoticeTime < 2) Label(Input.Notice, Ore, View.X / 2, Bottom - 160, 1.2f, true);
	if (Game.bSimPaused) Label(TEXT("Pausa"), White, View.X / 2, 60, 2.f, true);
	if (Sim.winner)
	{
		Label(*Sim.winner == Player ? TEXT("Victoria") : TEXT("Derrota"), *Sim.winner == Player ? White : Red, View.X / 2, View.Y * 0.3, 4.f, true);
		Label(TEXT("Intro para volver al menú"), White, View.X / 2, View.Y * 0.3 + 90, 1.4f, true);
	}
}
