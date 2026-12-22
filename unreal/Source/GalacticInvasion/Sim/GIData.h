// Definiciones de facciones, naves y mapa. Todo el equilibrio del juego vive en GIData.cpp.
#pragma once

#include "GIMath.h"

#include <array>
#include <string>
#include <vector>

namespace gi
{
enum class Faction { Human, Alien };
enum class ShipType { Mothership, Collector, Fighter, Corvette, Frigate, Destroyer };
enum class ShipSize { S, M, L, XL };
enum class WeaponKind { Bolt, Plasma, Heavy, Beam };
enum class Level { Easy, Normal, Hard };

constexpr int kFactions = 2;
constexpr int kShipTypes = 6;
constexpr std::array<Faction, kFactions> kBothFactions = {Faction::Human, Faction::Alien};
constexpr std::array<ShipType, 5> kBuildOrder = {ShipType::Collector, ShipType::Fighter, ShipType::Corvette, ShipType::Frigate, ShipType::Destroyer};

constexpr int kPopCap = 60;
constexpr int kStartRes = 1000;
constexpr int kMaxQueue = 8;
constexpr double kMapHalf = 2600;
constexpr double kMaxHeight = 900;
constexpr uint32_t kMapSeed = 1337;

constexpr int idx(Faction f) { return static_cast<int>(f); }
constexpr int idx(ShipType t) { return static_cast<int>(t); }
constexpr int idx(ShipSize s) { return static_cast<int>(s); }
constexpr Faction enemyOf(Faction f) { return f == Faction::Human ? Faction::Alien : Faction::Human; }

struct WeaponDef
{
	WeaponKind kind;
	double range, dmg, cd, speed;
	std::array<double, 4> mult; // Daño según el tamaño del objetivo (S, M, L, XL).
	double against(ShipSize s) const { return mult[static_cast<size_t>(s)]; }
};

struct ShipDef
{
	std::string name; // UTF-8
	ShipSize size;
	double hp, speed, turn, radius;
	int pop;
	double regen; // Fracción de casco por segundo.
	int cost;     // 0: no se puede construir.
	double time, cargo, mineRate;
	std::vector<WeaponDef> weapons;
};

struct FieldDef { double x, y, z, radius; int count; double rich; };
struct LevelDef { double income; int collectors; int wave; int grow; double think; };

const ShipDef& shipDef(Faction f, ShipType t);
const LevelDef& levelDef(Level l);
const std::vector<FieldDef>& mapFields();
const std::vector<ShipType>& startFleet();
Vec3 basePos(Faction f);
double sensorRange(ShipType t, ShipSize s);
} // namespace gi
