#include "GIData.h"

namespace gi
{
namespace
{
using K = WeaponKind;
using Z = ShipSize;

constexpr std::array<double, 4> kMain = {1, 1, 0.8, 0.6};
constexpr std::array<double, 4> kLight = {1, 1, 0.7, 0.5};
constexpr std::array<double, 4> kFlak = {1.5, 1, 0.6, 0.5};
constexpr std::array<double, 4> kSiege = {0.25, 0.7, 1, 1.2};
constexpr std::array<double, 4> kLance = {0.1, 0.5, 1, 1.3};
constexpr std::array<double, 4> kTurret = {1, 1, 0.6, 0.4};

// Mismo orden que ShipType.
// nombre, tamaño, casco, velocidad, giro, radio, flota, regeneración, coste, tiempo, carga, minería,
//   armas: {tipo, alcance, daño, cadencia, velocidad, multiplicadores}
const std::array<std::array<ShipDef, kShipTypes>, kFactions>& allShips()
{
	static const std::array<std::array<ShipDef, kShipTypes>, kFactions> ships = {{
		{{
			{"Nave Nodriza", Z::XL, 9000, 9, 0.25, 70, 0, 0, 0, 0, 0, 0,
				{{K::Bolt, 300, 11, 0.35, 420, kMain}, {K::Bolt, 300, 11, 0.35, 420, kMain}}},
			{"Recolector", Z::M, 462, 42, 1.6, 9, 1, 0, 250, 8, 120, 20, {}},
			{"Interceptor", Z::S, 121, 100, 2.8, 4, 1, 0, 90, 4, 0, 0,
				{{K::Bolt, 120, 7, 0.3, 380, kLight}}},
			{"Corbeta", Z::M, 484, 60, 1.8, 8, 2, 0, 220, 8, 0, 0,
				{{K::Bolt, 190, 16, 0.5, 420, kFlak}}},
			{"Fragata de Asalto", Z::L, 1760, 30, 0.7, 18, 4, 0, 600, 16, 0, 0,
				{{K::Heavy, 310, 75, 1.5, 300, kSiege}}},
			{"Destructor", Z::XL, 4620, 20, 0.4, 32, 8, 0, 1400, 30, 0, 0,
				{{K::Beam, 390, 210, 2.6, 0, kLance}, {K::Bolt, 220, 10, 0.4, 420, kTurret}}},
		}},
		{{
			{"Colmena Madre", Z::XL, 9500, 10, 0.28, 75, 0, 0.002, 0, 0, 0, 0,
				{{K::Plasma, 280, 12, 0.38, 380, kMain}, {K::Plasma, 280, 12, 0.38, 380, kMain}}},
			{"Cosechador", Z::M, 330, 48, 1.8, 9, 1, 0.003, 220, 7, 110, 20, {}},
			{"Z\xC3\xA1ngano", Z::S, 75, 115, 3.1, 4, 1, 0.003, 65, 3, 0, 0,
				{{K::Plasma, 105, 5.5, 0.28, 360, kLight}}},
			{"Acechador", Z::M, 350, 70, 2.0, 8, 2, 0.003, 190, 7, 0, 0,
				{{K::Plasma, 170, 14, 0.45, 400, kFlak}}},
			{"Devastador", Z::L, 1300, 34, 0.8, 18, 4, 0.003, 520, 14, 0, 0,
				{{K::Heavy, 280, 66, 1.4, 280, kSiege}}},
			{"Leviat\xC3\xA1n", Z::XL, 3700, 22, 0.45, 32, 8, 0.003, 1250, 27, 0, 0,
				{{K::Beam, 360, 190, 2.5, 0, kLance}, {K::Plasma, 200, 9, 0.4, 380, kTurret}}},
		}},
	}};
	return ships;
}
} // namespace

const ShipDef& shipDef(Faction f, ShipType t)
{
	return allShips()[static_cast<size_t>(f)][static_cast<size_t>(t)];
}

const LevelDef& levelDef(Level l)
{
	static const std::array<LevelDef, 3> levels = {{
		{0.7, 4, 9, 3, 2.5},
		{1, 6, 12, 5, 1.2},
		{1.3, 8, 15, 8, 0.6},
	}};
	return levels[static_cast<size_t>(l)];
}

// Mapa de pruebas "Sector Cero".
const std::vector<FieldDef>& mapFields()
{
	static const std::vector<FieldDef> fields = {
		{-1380, -30, 400, 150, 7, 1},
		{-1750, 50, -430, 150, 6, 1},
		{1380, 30, -400, 150, 7, 1},
		{1750, -50, 430, 150, 6, 1},
		{0, 0, 0, 230, 11, 1.6},
		{-520, 160, -820, 170, 7, 1.2},
		{520, -160, 820, 170, 7, 1.2},
		{-350, -120, 1150, 140, 5, 1},
		{350, 120, -1150, 140, 5, 1},
	};
	return fields;
}

const std::vector<ShipType>& startFleet()
{
	using T = ShipType;
	static const std::vector<ShipType> fleet = {T::Collector, T::Collector, T::Collector, T::Fighter, T::Fighter, T::Fighter, T::Fighter, T::Corvette};
	return fleet;
}

Vec3 basePos(Faction f)
{
	return f == Faction::Human ? Vec3(-1500, 0, 0) : Vec3(1500, 0, 0);
}

double sensorRange(ShipType t, ShipSize s)
{
	if (t == ShipType::Mothership) return 1000;
	static const std::array<double, 4> ranges = {480, 520, 600, 720};
	return ranges[static_cast<size_t>(s)];
}
} // namespace gi
