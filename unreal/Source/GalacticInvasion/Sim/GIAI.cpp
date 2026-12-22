#include "GIAI.h"

#include <algorithm>

namespace gi
{
namespace
{
int popOf(const std::vector<Ship*>& list)
{
	int n = 0;
	for (const Ship* s : list) n += s->def->pop;
	return n;
}
} // namespace

AI::AI(Sim& inSim, Faction faction, Level level)
	: sim(inSim), f(faction), enemy(enemyOf(faction)), def(levelDef(level)), waveSize(def.wave)
{
	sim.team(f).income = def.income;
}

void AI::update(double dt)
{
	timer -= dt;
	if (timer > 0) return;
	timer = def.think;
	Fleet mine, army;
	int collectors = 0;
	for (Ship* s : sim.ships)
	{
		if (s->faction != f || s->dead) continue;
		mine.push_back(s);
		if (s->armed() && !s->mother) army.push_back(s);
		if (s->type != ShipType::Collector) continue;
		collectors++;
		if (s->order.type == OrderType::Idle) sim.autoMine(*s);
	}
	production(army, collectors);
	war(army, mine);
}

void AI::production(const Fleet& army, int collectors)
{
	const std::vector<ShipType>& queue = sim.team(f).queue;
	if (queue.size() >= 2) return;
	const auto count = [&](ShipType t)
	{
		return std::count_if(army.begin(), army.end(), [t](const Ship* s) { return s->type == t; }) + std::count(queue.begin(), queue.end(), t);
	};
	if (collectors + count(ShipType::Collector) < def.collectors && (army.size() >= 4 || collectors < 3))
	{
		sim.build(f, ShipType::Collector);
		return;
	}
	std::array<int, 4> seen = {0, 0, 0, 0};
	for (const Ship* e : sim.ships) if (e->faction == enemy && e->seenBy(f) && !e->mother) seen[static_cast<size_t>(e->def->size)]++;
	const auto saw = [&](ShipSize s) { return static_cast<double>(seen[static_cast<size_t>(s)]); };

	// Peso deseado de cada tipo; crece hacia naves grandes con el tiempo y responde a lo que ve.
	struct Want { ShipType type; double weight; };
	const std::array<Want, 4> want = {{
		{ShipType::Fighter, 6 + saw(ShipSize::L) * 0.5},
		{ShipType::Corvette, 3 + saw(ShipSize::S) * 0.5},
		{ShipType::Frigate, sim.time > 100 ? 3 + saw(ShipSize::L) + saw(ShipSize::XL) * 1.5 : 0},
		{ShipType::Destroyer, sim.time > 330 ? 1.6 + saw(ShipSize::XL) : 0},
	}};
	ShipType best = ShipType::Fighter;
	double bs = kInf;
	for (const Want& w : want)
	{
		if (w.weight <= 0) continue;
		const double r = (static_cast<double>(count(w.type)) + 0.5) / w.weight;
		if (r < bs) { bs = r; best = w.type; }
	}
	// Ahorra para la nave elegida; si no cabe en la flota, construye otra más pequeña.
	if (sim.build(f, best) == BuildResult::FleetFull)
		for (ShipType t : {ShipType::Frigate, ShipType::Corvette, ShipType::Fighter})
			if (sim.build(f, t) == BuildResult::Ok) break;
}

void AI::war(const Fleet& army, const Fleet& mine)
{
	const Ship& mother = *sim.team(f).mother;
	const Ship& target = *sim.team(enemy).mother;
	wave.erase(std::remove_if(wave.begin(), wave.end(), [](const Ship* s) { return s->dead; }), wave.end());

	// Defensa: enemigos visibles cerca de la base o de los recolectores.
	const Ship* threat = nullptr;
	double td = kInf;
	for (const Ship* e : sim.ships)
	{
		if (e->faction != enemy || !e->seenBy(f)) continue;
		const bool close = std::any_of(mine.begin(), mine.end(), [e](const Ship* s)
		{
			return (s->mother || s->type == ShipType::Collector) && s->pos.dist(e->pos) < (s->mother ? 620 : 260);
		});
		const double d = e->pos.dist(mother.pos);
		if (close && d < td) { td = d; threat = e; }
	}
	Fleet free;
	for (Ship* s : army) if (std::find(wave.begin(), wave.end(), s) == wave.end()) free.push_back(s);

	if (threat)
	{
		defending = true;
		for (Ship* s : free)
		{
			if (s->target || (s->order.type == OrderType::AttackMove && s->order.dest.dist(threat->pos) < 250)) continue;
			Order o;
			o.type = OrderType::AttackMove;
			o.dest = threat->pos;
			sim.setOrder(*s, o);
		}
		// La oleada vuelve solo si la nodriza corre peligro serio.
		if (!wave.empty() && mother.hp < mother.maxHp * 0.4 && sim.time - mother.hitT < 5) retreat();
		return;
	}
	if (defending) { defending = false; gather(free); }

	if (!wave.empty())
	{
		if (popOf(wave) < wavePop * 0.3 && target.hp > 2500) { retreat(); return; }
		Fleet idle;
		for (Ship* s : wave) if (s->order.type == OrderType::Idle && !s->target) idle.push_back(s);
		sim.orderMove(idle, target.pos, true, Formation::Wall);
		return;
	}
	const int strength = popOf(free);
	if (strength >= waveSize || (sim.pop(f) >= 56 && strength > 10))
	{
		wave = free;
		wavePop = strength;
		waveSize = std::min(42, waveSize + def.grow);
		sim.orderMove(free, target.pos, true, Formation::Wall);
	}
}

void AI::retreat()
{
	gather(wave);
	wave.clear();
}

void AI::gather(const Fleet& list)
{
	const Ship& m = *sim.team(f).mother;
	sim.orderMove(list, m.pos + m.fwd * 260, false, Formation::Wall);
}
} // namespace gi
