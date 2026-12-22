// Simulación del juego: vuelo, combate, minería, construcción y visión. No depende de Unreal,
// así que se compila y se prueba con un compilador normal (ver unreal/Tests).
#pragma once

#include "GIData.h"

#include <array>
#include <deque>
#include <memory>
#include <optional>
#include <vector>

namespace gi
{
class AI;
struct Ship;

struct Asteroid
{
	int id = 0;
	int field = 0;
	Vec3 pos;
	double radius = 0, res = 0, max = 0;
	int variant = 0;
	double spin = 0;
};

enum class OrderType { Idle, Move, AttackMove, Attack, Guard, Mine };

struct Order
{
	OrderType type = OrderType::Idle;
	Vec3 dest;                     // Move, AttackMove
	double cap = kInf;             // Velocidad máxima del grupo
	std::optional<Vec3> face;      // Hacia dónde mirar al llegar
	Ship* target = nullptr;        // Attack, Guard
	Vec3 offset;                   // Guard
	Asteroid* asteroid = nullptr;  // Mine
	bool returning = false;        // Mine
};

struct Ship
{
	int id = 0;
	Faction faction = Faction::Human;
	ShipType type = ShipType::Fighter;
	const ShipDef* def = nullptr;
	double radius = 0;
	bool mother = false;

	Vec3 pos, vel, fwd;
	Quat quat;
	double bank = 0, throttle = 0;
	double hp = 0, maxHp = 0;
	bool dead = false;

	Order order;
	Vec3 anchor;
	Ship* target = nullptr;
	double scan = 0;
	std::vector<double> cds;
	std::vector<Ship*> wTargets;

	double cargo = 0;
	bool mining = false;
	double breakT = 0;
	Vec3 breakTo;
	double hitT = -99;
	std::array<bool, kFactions> seen = {false, false};

	bool armed() const { return !def->weapons.empty(); }
	bool seenBy(Faction f) const { return seen[static_cast<size_t>(f)]; }
};

struct Shot
{
	WeaponKind kind = WeaponKind::Bolt;
	Faction faction = Faction::Human;
	Vec3 pos, vel;
	double life = 0, dmg = 0;
	Ship* target = nullptr;
	Ship* src = nullptr;
};

struct Team
{
	Faction faction = Faction::Human;
	double res = kStartRes, mined = 0, income = 1, progress = 0;
	std::vector<ShipType> queue;
	std::optional<Vec3> rally;
	Ship* mother = nullptr;
	int kills = 0, lost = 0, built = 0;
};

enum class EventType { Built, Deposit, Beam, Shot, Hit, Alert, Boom, Win };

struct Event
{
	EventType type = EventType::Hit;
	Faction faction = Faction::Human;
	WeaponKind kind = WeaponKind::Bolt;
	Ship* ship = nullptr;   // Built, Alert, Boom; en Beam, quien dispara
	Ship* target = nullptr; // Beam
	Vec3 pos;
	double amount = 0;      // Deposit
};

enum class Formation { Delta, Wall, Sphere };
enum class BuildResult { Ok, NotAllowed, QueueFull, NoOre, FleetFull };

class Sim
{
public:
	explicit Sim(uint32_t seed = kMapSeed, std::optional<Level> humanAi = {}, std::optional<Level> alienAi = {});
	~Sim();
	Sim(const Sim&) = delete;
	Sim& operator=(const Sim&) = delete;

	void step(double dt);

	// Consultas
	Team& team(Faction f) { return teams[static_cast<size_t>(f)]; }
	int pop(Faction f) const;
	Asteroid* nearestAsteroid(const Vec3& pos, int field = -1);

	// Órdenes
	Ship* spawn(Faction f, ShipType type, const Vec3& pos, const Vec3& face);
	void setOrder(Ship& s, const Order& order);
	void autoMine(Ship& s);
	void orderMove(const std::vector<Ship*>& list, Vec3 dest, bool attack = false, Formation formation = Formation::Delta);
	void orderAttack(const std::vector<Ship*>& list, Ship* target);
	void orderMine(const std::vector<Ship*>& list, Asteroid* asteroid);
	void orderGuard(const std::vector<Ship*>& list, Ship* target);
	void orderDock(const std::vector<Ship*>& list);
	void orderStop(const std::vector<Ship*>& list);
	BuildResult build(Faction f, ShipType type);
	void cancel(Faction f, int i);

	double time = 0;
	// Naves vivas. Los punteros siguen siendo válidos tras morir la nave, hasta destruir la simulación.
	std::vector<Ship*> ships;
	std::deque<Asteroid> asteroids;
	std::vector<Shot> shots;
	std::vector<Event> events; // Los consume y vacía quien dibuja.
	std::optional<Faction> winner;

private:
	void genMap();
	void spawnBase(Faction f);
	void updateProduction(Team& t, double dt);
	void updateShip(Ship& s, double dt);
	void arrive(Ship& s);
	void scanTargets(Ship& s, double mainRange);
	Ship* nearestEnemy(const Ship& s, double range, const Vec3& pos) const;
	Ship* bestFor(const Ship& s, const WeaponDef& w) const;
	void engage(Ship& s, Ship& t, double dt);
	void turn(Ship& s, const Vec3& dir, double dt);
	bool fly(Ship& s, const Vec3& dest, double dt, double cap = kInf, const Vec3* face = nullptr, bool pass = false, const void* ignore = nullptr);
	void avoid(const Ship& s, Vec3& dir, double dist, double speed, const void* ignore) const;
	void mine(Ship& s, double dt);
	void fireWeapons(Ship& s, double dt);
	void updateShots(double dt);
	void damage(Ship& t, double dmg, Ship& src, const Vec3& at, WeaponKind kind);
	void separate();
	void updateVision();

	Rng rnd;
	int nextId = 1;
	double visTimer = 0;
	std::deque<Ship> pool; // Dueño de todas las naves de la partida.
	std::array<Team, kFactions> teams;
	std::vector<std::unique_ptr<AI>> ais;
};
} // namespace gi
