// Pruebas de la simulación C++ sin Unreal.
//   gi_tests                          pruebas de reglas y equilibrio
//   gi_tests trace <semilla> <seg>    estado de la partida, para comparar con la versión web
#include "../Source/GalacticInvasion/Sim/GISim.h"

#include <cstdio>
#include <cstdlib>
#include <cstring>

using namespace gi;

namespace
{
constexpr double DT = 1.0 / 30;
int failures = 0;

void expect(bool ok, const char* what)
{
	std::printf("%s %s\n", ok ? "ok   " : "FALLO", what);
	if (!ok) failures++;
}

void run(Sim& sim, double secs)
{
	for (int i = 0; i < secs / DT && !sim.winner; i++) { sim.step(DT); sim.events.clear(); }
}

std::vector<Ship*> of(Sim& sim, Faction f, ShipType t)
{
	std::vector<Ship*> out;
	for (Ship* s : sim.ships) if (s->faction == f && s->type == t) out.push_back(s);
	return out;
}

int trace(uint32_t seed, int secs)
{
	Sim sim(seed, Level::Normal, Level::Normal);
	for (int i = 0; i <= secs * 30; i++)
	{
		if (i % 150 == 0)
		{
			const Team &h = sim.team(Faction::Human), &a = sim.team(Faction::Alien);
			std::printf("T %d %.17g %.17g %d %d %d %d %zu\n", i / 30, h.res, a.res, h.built, a.built, h.lost, a.lost, sim.ships.size());
			for (const Ship* s : sim.ships)
				std::printf("%d %d %d %.17g %.17g %.17g %.17g %.17g\n", s->id, idx(s->faction), idx(s->type), s->pos.x, s->pos.y, s->pos.z, s->hp, s->cargo);
		}
		sim.step(DT);
		sim.events.clear();
	}
	return 0;
}

void rules()
{
	{
		Sim sim;
		run(sim, 90);
		expect(sim.team(Faction::Human).mined > 600 && sim.team(Faction::Alien).mined > 600, "los recolectores extraen y entregan mineral");
	}
	{
		Sim sim;
		const Vec3 m = sim.team(Faction::Human).mother->pos;
		std::vector<Ship*> fleet = of(sim, Faction::Human, ShipType::Fighter);
		for (Ship* s : of(sim, Faction::Human, ShipType::Corvette)) fleet.push_back(s);
		const Vec3 dest(m.x - 400, 220, m.z); // Al otro lado de la nodriza.
		sim.orderMove(fleet, dest, false, Formation::Sphere);
		run(sim, 40);
		bool ok = !fleet.empty();
		for (const Ship* s : fleet) ok = ok && s->pos.dist(dest) < 60;
		expect(ok, "las naves llegan a su destino en 3D y rodean obstáculos");
	}
	{
		Sim sim;
		Team& t = sim.team(Faction::Human);
		bool ok = sim.build(Faction::Human, ShipType::Fighter) == BuildResult::Ok && t.res == kStartRes - 90;
		sim.cancel(Faction::Human, 0);
		ok = ok && t.res == kStartRes;
		t.res = 100;
		ok = ok && sim.build(Faction::Human, ShipType::Destroyer) == BuildResult::NoOre;
		sim.build(Faction::Human, ShipType::Fighter);
		run(sim, 6);
		expect(ok && of(sim, Faction::Human, ShipType::Fighter).size() == 5, "la construcción cobra, respeta la cola y permite cancelar");
	}
	{
		Sim sim;
		Ship* e = sim.team(Faction::Alien).mother;
		std::vector<Ship*> fleet;
		for (int i = 0; i < 8; i++) fleet.push_back(sim.spawn(Faction::Human, ShipType::Destroyer, e->pos + Vec3(-600, 0, (i - 4) * 80), {1, 0, 0}));
		sim.orderAttack(fleet, e);
		run(sim, 120);
		expect(sim.winner == Faction::Human, "un ataque destruye la nodriza y decide la partida");
	}
	{
		Sim sim;
		Ship* mother = sim.team(Faction::Human).mother;
		std::vector<Ship*> fleet = of(sim, Faction::Human, ShipType::Fighter);
		sim.orderGuard(fleet, mother);
		run(sim, 20);
		bool ok = !fleet.empty();
		for (const Ship* s : fleet) ok = ok && s->order.type == OrderType::Guard && s->pos.dist(mother->pos) < 200;
		sim.orderStop(fleet);
		for (const Ship* s : fleet) ok = ok && s->order.type == OrderType::Idle;
		expect(ok, "la escolta acompaña a la nodriza y detener la cancela");
	}
}

void balance()
{
	int wins[2] = {0, 0};
	bool ended = true, finite = true;
	for (uint32_t seed = 1; seed <= 8; seed++)
	{
		Sim sim(seed, Level::Normal, Level::Normal);
		run(sim, 2400);
		for (const Ship* s : sim.ships) finite = finite && std::isfinite(s->pos.x + s->pos.y + s->pos.z + s->hp);
		if (!sim.winner) { ended = false; continue; }
		wins[idx(*sim.winner)]++;
		std::printf("      semilla %u: %s en %.1f min\n", seed, *sim.winner == Faction::Human ? "humanos" : "alienígenas", sim.time / 60);
	}
	expect(ended && finite, "IA contra IA: todas las partidas terminan y nada diverge");
	expect(wins[0] && wins[1], "ninguna facción gana siempre");
}
} // namespace

int main(int argc, char** argv)
{
	if (argc == 4 && !std::strcmp(argv[1], "trace")) return trace(static_cast<uint32_t>(std::atoi(argv[2])), std::atoi(argv[3]));
	rules();
	balance();
	return failures ? 1 : 0;
}
