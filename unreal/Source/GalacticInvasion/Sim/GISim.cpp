#include "GISim.h"

#include "GIAI.h"

#include <algorithm>

namespace gi
{
namespace
{
double jsRound(double v) { return std::floor(v + 0.5); }

// Posiciones relativas (x: derecha, y: arriba, z: delante) para n naves separadas s.
std::vector<Vec3> formationSlots(Formation kind, int n, double s)
{
	std::vector<Vec3> out;
	if (kind == Formation::Wall)
	{
		const int w = static_cast<int>(std::ceil(std::sqrt(n * 1.8)));
		const int rows = (n + w - 1) / w;
		for (int i = 0; i < n; i++)
		{
			const int r = i / w, inRow = std::min(w, n - r * w);
			out.emplace_back((i % w - (inRow - 1) / 2.0) * s, (r - (rows - 1) / 2.0) * s, 0.0);
		}
	}
	else if (kind == Formation::Sphere)
	{
		const double R = n < 2 ? 0 : s * std::sqrt(static_cast<double>(n)) * 0.42;
		for (int i = 0; i < n; i++)
		{
			const double y = 1 - (2 * (i + 0.5)) / n, r = std::sqrt(1 - y * y), a = i * 2.39996;
			out.emplace_back(std::cos(a) * r * R, y * R, std::sin(a) * r * R);
		}
	}
	else
	{
		for (int i = 0; i < n; i++)
		{
			const int k = (i + 1) / 2, side = i % 2 ? 1 : -1;
			out.emplace_back(side * k * s * 0.85, 0.0, -k * s * 0.7);
		}
	}
	return out;
}
} // namespace

Sim::Sim(uint32_t seed, std::optional<Level> humanAi, std::optional<Level> alienAi) : rnd(seed)
{
	for (Faction f : kBothFactions) team(f).faction = f;
	genMap();
	for (Faction f : kBothFactions) spawnBase(f);
	if (humanAi) ais.push_back(std::make_unique<AI>(*this, Faction::Human, *humanAi));
	if (alienAi) ais.push_back(std::make_unique<AI>(*this, Faction::Alien, *alienAi));
	updateVision();
}

Sim::~Sim() = default;

void Sim::genMap()
{
	int field = 0;
	for (const FieldDef& fd : mapFields())
	{
		for (int i = 0; i < fd.count; i++)
		{
			Asteroid a;
			a.field = field;
			a.radius = 13 + rnd() * 17;
			for (int t = 0; t < 40; t++)
			{
				const double ang = rnd() * kPi * 2;
				const double d = std::sqrt(rnd()) * fd.radius;
				const double h = rnd();
				a.pos = {fd.x + std::cos(ang) * d, fd.y + (h - 0.5) * fd.radius * 0.5, fd.z + std::sin(ang) * d};
				if (std::all_of(asteroids.begin(), asteroids.end(), [&](const Asteroid& o) { return o.pos.dist(a.pos) > o.radius + a.radius + 24; })) break;
			}
			a.res = a.max = jsRound(a.radius * 75 * fd.rich);
			a.id = nextId++;
			a.variant = static_cast<int>(rnd() * 4);
			a.spin = rnd() * 6;
			asteroids.push_back(a);
		}
		field++;
	}
}

void Sim::spawnBase(Faction f)
{
	const Vec3 base = basePos(f);
	const Vec3 face(base.x > 0 ? -1 : 1, 0, 0);
	team(f).mother = spawn(f, ShipType::Mothership, base, face);
	const Vec3 right = face.cross(kUp);
	const std::vector<ShipType>& fleet = startFleet();
	for (size_t i = 0; i < fleet.size(); i++)
	{
		const double side = (static_cast<double>(i) - static_cast<double>(fleet.size()) / 2 + 0.5) * 26;
		Ship* s = spawn(f, fleet[i], base + face * 130 + right * side, face);
		if (fleet[i] == ShipType::Collector) autoMine(*s);
	}
}

Ship* Sim::spawn(Faction f, ShipType type, const Vec3& pos, const Vec3& face)
{
	pool.emplace_back();
	Ship& s = pool.back();
	s.def = &shipDef(f, type);
	s.id = nextId++;
	s.faction = f;
	s.type = type;
	s.radius = s.def->radius;
	s.mother = type == ShipType::Mothership;
	s.pos = s.anchor = pos;
	s.fwd = face.normalized();
	s.quat = Quat::facing(s.fwd, kUp);
	s.hp = s.maxHp = s.def->hp;
	s.scan = rnd() * 0.4;
	for (size_t i = 0; i < s.def->weapons.size(); i++) s.cds.push_back(rnd() * 0.5);
	s.wTargets.assign(s.def->weapons.size(), nullptr);
	s.seen[static_cast<size_t>(f)] = true;
	ships.push_back(&s);
	return &s;
}

// ---------- Consultas ----------
int Sim::pop(Faction f) const
{
	int n = 0;
	for (const Ship* s : ships) if (s->faction == f) n += s->def->pop;
	for (ShipType t : teams[static_cast<size_t>(f)].queue) n += shipDef(f, t).pop;
	return n;
}

Asteroid* Sim::nearestAsteroid(const Vec3& pos, int field)
{
	Asteroid* best = nullptr;
	double bd = kInf;
	for (Asteroid& a : asteroids)
	{
		if (a.res <= 0) continue;
		const double d = a.pos.dist(pos) + (a.field == field ? -300 : 0);
		if (d < bd) { bd = d; best = &a; }
	}
	return best;
}

// Prefiere objetivos cercanos contra los que su arma es eficaz.
Ship* Sim::nearestEnemy(const Ship& s, double range, const Vec3& pos) const
{
	Ship* best = nullptr;
	double bs = kInf;
	const WeaponDef& w = s.def->weapons[0];
	for (Ship* e : ships)
	{
		if (e->faction == s.faction || e->dead) continue;
		const double d = e->pos.dist(pos) - e->radius;
		if (d > range) continue;
		const double score = d / w.against(e->def->size) + (e->type == ShipType::Collector ? 40 : 0);
		if (score < bs) { bs = score; best = e; }
	}
	return best;
}

Ship* Sim::bestFor(const Ship& s, const WeaponDef& w) const
{
	Ship* best = nullptr;
	double bs = kInf;
	for (Ship* e : ships)
	{
		if (e->faction == s.faction || e->dead) continue;
		const double d = e->pos.dist(s.pos) - e->radius;
		if (d > w.range) continue;
		const double k = d / w.against(e->def->size);
		if (k < bs) { bs = k; best = e; }
	}
	return best;
}

// ---------- Órdenes ----------
void Sim::setOrder(Ship& s, const Order& order)
{
	s.order = order;
	s.target = order.type == OrderType::Attack ? order.target : nullptr;
	s.breakT = 0;
	s.mining = false;
	if (order.type == OrderType::Idle) s.anchor = s.pos;
}

void Sim::autoMine(Ship& s)
{
	Order o;
	o.type = OrderType::Mine;
	o.asteroid = nearestAsteroid(s.pos);
	if (o.asteroid) setOrder(s, o);
}

void Sim::orderMove(const std::vector<Ship*>& input, Vec3 dest, bool attack, Formation formation)
{
	if (input.empty()) return;
	const Vec3 flat(dest.x, 0, dest.z);
	if (flat.length() > kMapHalf)
	{
		const Vec3 edge = flat.withLength(kMapHalf);
		dest.x = edge.x;
		dest.z = edge.z;
	}
	dest.y = std::max(-kMaxHeight, std::min(kMaxHeight, dest.y));

	std::vector<Ship*> list = input;
	std::stable_sort(list.begin(), list.end(), [](const Ship* p, const Ship* q) { return p->radius > q->radius; });
	Vec3 center;
	double maxR = 0, cap = kInf;
	for (const Ship* s : list)
	{
		center += s->pos;
		maxR = std::max(maxR, s->radius);
		cap = std::min(cap, s->def->speed);
	}
	center = center.over(static_cast<double>(list.size()));
	Vec3 f = dest - center;
	f.y = 0;
	if (f.lengthSq() < 1) { f = list[0]->fwd; f.y = 0; }
	if (f.lengthSq() < 1e-4) f = {0, 0, 1};
	f = f.normalized();
	const Vec3 right = f.cross(kUp);
	const std::vector<Vec3> slots = formationSlots(formation, static_cast<int>(list.size()), std::max(20.0, maxR * 2.6));
	for (size_t i = 0; i < list.size(); i++)
	{
		Order o;
		o.type = attack && list[i]->armed() ? OrderType::AttackMove : OrderType::Move;
		o.dest = dest + right * slots[i].x + kUp * slots[i].y + f * slots[i].z;
		o.cap = cap;
		o.face = f;
		setOrder(*list[i], o);
	}
}

void Sim::orderAttack(const std::vector<Ship*>& list, Ship* target)
{
	Order o;
	o.type = OrderType::Attack;
	o.target = target;
	for (Ship* s : list) if (s->armed()) setOrder(*s, o);
}

void Sim::orderMine(const std::vector<Ship*>& list, Asteroid* asteroid)
{
	Order o;
	o.type = OrderType::Mine;
	o.asteroid = asteroid;
	for (Ship* s : list) if (s->type == ShipType::Collector) setOrder(*s, o);
}

void Sim::orderGuard(const std::vector<Ship*>& input, Ship* target)
{
	std::vector<Ship*> list;
	for (Ship* s : input) if (s != target && s->armed() && !s->mother) list.push_back(s);
	for (size_t i = 0; i < list.size(); i++)
	{
		const double a = (static_cast<double>(i) / static_cast<double>(list.size())) * kPi * 2;
		const double R = target->radius * 1.5 + list[i]->radius * 2 + 18;
		Order o;
		o.type = OrderType::Guard;
		o.target = target;
		o.offset = {std::cos(a) * R, (i % 2 ? 1 : -1) * R * 0.25, std::sin(a) * R};
		setOrder(*list[i], o);
	}
}

void Sim::orderDock(const std::vector<Ship*>& list)
{
	for (Ship* s : list)
	{
		if (s->type != ShipType::Collector) continue;
		Order o;
		o.type = OrderType::Mine;
		o.asteroid = nearestAsteroid(s->pos);
		o.returning = true;
		setOrder(*s, o);
	}
}

void Sim::orderStop(const std::vector<Ship*>& list)
{
	for (Ship* s : list) setOrder(*s, Order());
}

BuildResult Sim::build(Faction f, ShipType type)
{
	Team& t = team(f);
	const ShipDef& d = shipDef(f, type);
	if (!d.cost || t.mother->dead) return BuildResult::NotAllowed;
	if (static_cast<int>(t.queue.size()) >= kMaxQueue) return BuildResult::QueueFull;
	if (t.res < d.cost) return BuildResult::NoOre;
	if (pop(f) + d.pop > kPopCap) return BuildResult::FleetFull;
	t.res -= d.cost;
	t.queue.push_back(type);
	return BuildResult::Ok;
}

void Sim::cancel(Faction f, int i)
{
	Team& t = team(f);
	if (i < 0 || i >= static_cast<int>(t.queue.size())) return;
	t.res += shipDef(f, t.queue[static_cast<size_t>(i)]).cost;
	t.queue.erase(t.queue.begin() + i);
	if (i == 0) t.progress = 0;
}

// ---------- Bucle ----------
void Sim::step(double dt)
{
	if (winner) dt *= 0.35; // Cámara lenta al terminar.
	time += dt;
	if (!winner) for (auto& ai : ais) ai->update(dt);
	for (Team& t : teams) updateProduction(t, dt);
	for (Ship* s : ships) if (!s->dead) updateShip(*s, dt);
	separate();
	updateShots(dt);
	visTimer -= dt;
	if (visTimer <= 0) { visTimer = 0.25; updateVision(); }
	ships.erase(std::remove_if(ships.begin(), ships.end(), [](const Ship* s) { return s->dead; }), ships.end());
}

void Sim::updateProduction(Team& t, double dt)
{
	if (t.queue.empty() || t.mother->dead) { t.progress = 0; return; }
	const ShipType type = t.queue.front();
	const ShipDef& def = shipDef(t.faction, type);
	t.progress += dt / def.time;
	if (t.progress < 1) return;
	t.progress = 0;
	t.queue.erase(t.queue.begin());
	t.built++;
	const Ship& m = *t.mother;
	const Vec3 out = m.fwd;
	Ship& s = *spawn(t.faction, type, m.pos + out * (m.radius * 1.05 + def.radius), out);
	s.vel = out * (def.speed * 0.6);
	if (type == ShipType::Collector && !t.rally) autoMine(s);
	else
	{
		const double a = rnd() * kPi * 2;
		const double r = 20 + rnd() * 70;
		const Vec3 base = t.rally ? *t.rally : m.pos + out * (m.radius + 170);
		const Vec3 right = out.cross(kUp);
		Order o;
		o.type = OrderType::Move;
		o.dest = base + right * (std::cos(a) * r) + kUp * (std::sin(a) * r * 0.5);
		setOrder(s, o);
	}
	Event e;
	e.type = EventType::Built;
	e.faction = t.faction;
	e.ship = &s;
	e.pos = s.pos;
	events.push_back(e);
}

void Sim::updateShip(Ship& s, double dt)
{
	s.mining = false;
	if (s.def->regen > 0 && s.hp < s.maxHp) s.hp = std::min(s.maxHp, s.hp + s.maxHp * s.def->regen * dt);
	if (s.target && s.target->dead) s.target = nullptr;

	s.scan -= dt;
	if (s.armed() && s.scan <= 0)
	{
		s.scan = 0.35 + rnd() * 0.2;
		scanTargets(s, s.def->weapons[0].range);
	}

	switch (s.order.type)
	{
	case OrderType::Move:
		if (fly(s, s.order.dest, dt, s.order.cap)) arrive(s);
		break;
	case OrderType::AttackMove:
		if (s.target) engage(s, *s.target, dt);
		else if (fly(s, s.order.dest, dt, s.order.cap)) arrive(s);
		break;
	case OrderType::Attack:
		if (!s.target) setOrder(s, Order());
		else if (!s.target->seenBy(s.faction))
		{
			Order o;
			o.type = OrderType::AttackMove;
			o.dest = s.target->pos;
			setOrder(s, o);
		}
		else engage(s, *s.target, dt);
		break;
	case OrderType::Guard:
		if (s.order.target->dead) setOrder(s, Order());
		else if (s.target) engage(s, *s.target, dt);
		else fly(s, s.order.target->pos + s.order.offset, dt);
		break;
	case OrderType::Mine:
		mine(s, dt);
		break;
	case OrderType::Idle:
		if (s.target && !s.mother) engage(s, *s.target, dt);
		else fly(s, s.anchor, dt, kInf, s.order.face ? &*s.order.face : nullptr);
		break;
	}
	s.pos += s.vel * dt;
	if (s.armed()) fireWeapons(s, dt);
}

void Sim::arrive(Ship& s)
{
	const Vec3 dest = s.order.dest;
	Order o;
	o.face = s.order.face;
	setOrder(s, o);
	s.anchor = dest;
}

void Sim::scanTargets(Ship& s, double mainRange)
{
	const Order& o = s.order;
	if (o.type == OrderType::Move) s.target = nullptr;
	else if (o.type != OrderType::Attack)
	{
		const Vec3 origin = o.type == OrderType::Guard ? o.target->pos : o.type == OrderType::Idle ? s.anchor : s.pos;
		const double leash = s.mother ? mainRange : std::max(260.0, mainRange * 1.4);
		const bool keep = s.target && s.target->pos.dist(origin) - s.target->radius < leash * 1.35;
		if (!keep || rnd() < 0.25) s.target = nearestEnemy(s, leash, origin);
	}
	// Cada torreta elige objetivo propio: el principal si llega; si no, el mejor a tiro.
	for (size_t i = 0; i < s.def->weapons.size(); i++)
	{
		const WeaponDef& w = s.def->weapons[i];
		Ship* t = s.target;
		const bool main = t && t->pos.dist(s.pos) - t->radius <= w.range;
		if (main && (i == 0 || w.against(t->def->size) >= 0.8)) { s.wTargets[i] = t; continue; }
		Ship* best = bestFor(s, w);
		s.wTargets[i] = best ? best : main ? t : nullptr;
	}
}

void Sim::engage(Ship& s, Ship& t, double dt)
{
	const WeaponDef& w = s.def->weapons[0];
	const double dist = s.pos.dist(t.pos) - t.radius;
	if (s.def->size == ShipSize::S)
	{
		// Pasadas de ataque: acercarse, disparar, romper y volver.
		if (s.breakT > 0)
		{
			s.breakT -= dt;
			fly(s, s.breakTo, dt, kInf, nullptr, true);
			return;
		}
		if (dist < 26 + s.radius)
		{
			s.breakT = 0.9 + rnd() * 0.9;
			Vec3 r;
			r.x = rnd() - 0.5;
			r.y = rnd() - 0.5;
			r.z = rnd() - 0.5;
			s.breakTo = (s.fwd + r.normalized() * 1.6).normalized() * (w.range * 2) + s.pos;
		}
		fly(s, t.pos + t.vel * std::min(1.0, dist / 300), dt, kInf, nullptr, true);
		return;
	}
	if (dist > w.range * 0.78) { fly(s, t.pos, dt, kInf, nullptr, true); return; }
	turn(s, (t.pos - s.pos).normalized(), dt);
	// Las corbetas orbitan; las grandes se detienen y encaran.
	const Vec3 v = s.def->size == ShipSize::M ? s.fwd.cross(kUp) * (s.def->speed * 0.45 * (s.id % 2 ? 1 : -1)) : Vec3();
	s.vel = s.vel.lerp(v, std::min(1.0, dt * 1.2));
	s.throttle = s.vel.length() / s.def->speed;
}

void Sim::turn(Ship& s, const Vec3& dir, double dt)
{
	const Vec3 up = std::abs(dir.y) > 0.98 ? Vec3(s.fwd.x, 0, s.fwd.z + 0.01).normalized() : kUp;
	const double side = s.fwd.x * dir.z - s.fwd.z * dir.x;
	s.quat.rotateTowards(Quat::facing(dir, up), s.def->turn * dt);
	s.fwd = s.quat.rotate({0, 0, 1});
	s.bank += (std::max(-1.0, std::min(1.0, side * 1.5)) - s.bank) * std::min(1.0, dt * 3);
}

// Vuela hacia dest. Devuelve true al llegar. pass: no frena al acercarse.
bool Sim::fly(Ship& s, const Vec3& dest, double dt, double cap, const Vec3* face, bool pass, const void* ignore)
{
	Vec3 dir = dest - s.pos;
	const double dist = dir.length();
	if (dist < std::max(3.0, s.radius * 0.35) && !pass)
	{
		s.vel = s.vel * std::max(0.0, 1 - dt * 2.5);
		s.throttle *= 1 - std::min(1.0, dt * 2);
		if (face) turn(s, *face, dt);
		else s.bank *= 1 - std::min(1.0, dt * 2);
		return true;
	}
	const double max = std::min(s.def->speed, cap);
	dir = dir.over(dist != 0 ? dist : 1);
	avoid(s, dir, dist, max, ignore);
	turn(s, dir, dt);
	const double align = std::max(0.0, s.fwd.dot(dir));
	double sp = max * (pass ? 0.35 + 0.65 * align : align * align);
	if (!pass) sp = std::min(sp, std::max(4.0, dist * s.def->turn * 0.8));
	s.throttle += (sp / s.def->speed - s.throttle) * std::min(1.0, dt * 3);
	s.vel = s.vel.lerp(s.fwd * sp, std::min(1.0, dt * (s.def->size == ShipSize::S ? 4 : 1.8)));
	return false;
}

// Desvía la dirección para rodear asteroides y naves nodriza.
void Sim::avoid(const Ship& s, Vec3& dir, double dist, double speed, const void* ignore) const
{
	const double look = std::min(dist, speed * 2.5 + s.radius * 2 + 30);
	const auto test = [&](const Vec3& pos, double radius)
	{
		const Vec3 to = pos - s.pos;
		const double along = to.dot(dir);
		const double R = radius * 1.15 + s.radius + 6;
		if (along <= 0 || along > look + R) return;
		Vec3 away = dir * along - to; // Del centro al punto más cercano del rayo.
		const double off = away.length();
		if (off >= R) return;
		if (off < 0.5) away = dir.cross(kUp) + kUp * 0.4;
		dir = (dir + away.normalized() * ((1.3 * (R - off)) / R + 0.25)).normalized();
	};
	for (const Asteroid& a : asteroids) if (&a != ignore) test(a.pos, a.radius);
	for (const Team& t : teams)
	{
		const Ship* m = t.mother;
		if (m != &s && m != ignore && m != s.order.target) test(m->pos, m->radius);
	}
}

void Sim::mine(Ship& s, double dt)
{
	Order& o = s.order;
	Team& t = team(s.faction);
	if (s.cargo >= s.def->cargo) o.returning = true;
	if (o.returning)
	{
		const Ship& m = *t.mother;
		if (m.dead) { setOrder(s, Order()); return; }
		if (s.pos.dist(m.pos) >= m.radius * 0.8 + s.radius + 14) { fly(s, m.pos, dt, kInf, nullptr, true, &m); return; }
		const double gain = jsRound(s.cargo * t.income);
		t.res += gain;
		t.mined += gain;
		if (gain > 0)
		{
			Event e;
			e.type = EventType::Deposit;
			e.faction = s.faction;
			e.pos = s.pos;
			e.amount = gain;
			events.push_back(e);
		}
		s.cargo = 0;
		o.returning = false;
		if (!o.asteroid) setOrder(s, Order());
		return;
	}
	if (!o.asteroid || o.asteroid->res <= 0)
	{
		o.asteroid = o.asteroid ? nearestAsteroid(o.asteroid->pos, o.asteroid->field) : nearestAsteroid(s.pos);
		if (!o.asteroid)
		{
			if (s.cargo > 0) o.returning = true;
			else setOrder(s, Order());
			return;
		}
	}
	Asteroid& a = *o.asteroid;
	if (s.pos.dist(a.pos) >= a.radius + s.radius + 16) { fly(s, a.pos, dt, kInf, nullptr, true, &a); return; }
	s.vel = s.vel * std::max(0.0, 1 - dt * 3);
	s.throttle *= 1 - std::min(1.0, dt * 3);
	turn(s, (a.pos - s.pos).normalized(), dt);
	const double n = std::min({s.def->mineRate * dt, a.res, s.def->cargo - s.cargo});
	a.res -= n;
	if (a.res < 0.01) a.res = 0;
	s.cargo += n;
	if (s.def->cargo - s.cargo < 0.01) s.cargo = s.def->cargo;
	s.mining = true;
}

void Sim::fireWeapons(Ship& s, double dt)
{
	for (size_t i = 0; i < s.def->weapons.size(); i++)
	{
		const WeaponDef& w = s.def->weapons[i];
		s.cds[i] -= dt;
		Ship* t = s.wTargets[i];
		if (!t || t->dead || s.cds[i] > 0) continue;
		Vec3 dir = t->pos - s.pos;
		const double d = dir.length();
		if (d - t->radius > w.range) continue;
		dir = dir.over(d != 0 ? d : 1);
		const double cone = s.def->size == ShipSize::S ? 0.86 : w.kind == WeaponKind::Heavy || w.kind == WeaponKind::Beam ? 0.92 : -1;
		if (s.fwd.dot(dir) < cone) continue;
		s.cds[i] = w.cd * (0.9 + rnd() * 0.2);

		Event e;
		e.faction = s.faction;
		e.kind = w.kind;
		e.ship = &s;
		e.target = t;
		e.pos = s.pos + dir * (s.radius * 0.8);
		if (w.kind == WeaponKind::Beam)
		{
			e.type = EventType::Beam;
			events.push_back(e);
			damage(*t, w.dmg * w.against(t->def->size), s, t->pos, w.kind);
			continue;
		}
		Vec3 aim = t->pos + t->vel * (d / w.speed);
		const double spread = d * 0.012;
		aim.x += (rnd() - 0.5) * spread;
		aim.y += (rnd() - 0.5) * spread;
		aim.z += (rnd() - 0.5) * spread;
		Shot p;
		p.kind = w.kind;
		p.faction = s.faction;
		p.pos = e.pos;
		p.vel = (aim - e.pos).withLength(w.speed);
		p.life = (w.range * 1.35 + t->radius) / w.speed;
		p.dmg = w.dmg * w.against(t->def->size);
		p.target = t;
		p.src = &s;
		shots.push_back(p);
		e.type = EventType::Shot;
		events.push_back(e);
	}
}

void Sim::updateShots(double dt)
{
	size_t n = 0;
	for (size_t i = 0; i < shots.size(); i++)
	{
		Shot p = shots[i];
		Ship& t = *p.target;
		p.life -= dt;
		if (p.life <= 0) continue;
		if (!t.dead)
		{
			if (p.kind == WeaponKind::Heavy) // Ligero guiado.
			{
				const Vec3 want = (t.pos - p.pos).withLength(p.vel.length());
				p.vel = p.vel.lerp(want, std::min(1.0, dt * 2)).withLength(want.length());
			}
			// Distancia del objetivo al segmento recorrido en este paso.
			const double L = p.vel.length() * dt;
			const Vec3 dir = p.vel.normalized();
			const double k = std::max(0.0, std::min(L, (t.pos - p.pos).dot(dir)));
			const Vec3 contact = p.pos + dir * k;
			if (contact.dist(t.pos) < t.radius * 0.75 + 2)
			{
				damage(t, p.dmg, *p.src, contact, p.kind);
				continue;
			}
		}
		p.pos += p.vel * dt;
		shots[n++] = p;
	}
	shots.resize(n);
}

void Sim::damage(Ship& t, double dmg, Ship& src, const Vec3& at, WeaponKind kind)
{
	if (t.dead) return;
	t.hp -= dmg;
	Event e;
	e.type = EventType::Hit;
	e.faction = src.faction;
	e.kind = kind;
	e.ship = &t;
	e.pos = at;
	events.push_back(e);
	e.faction = t.faction;
	e.pos = t.pos;
	if (time - t.hitT > 8) { e.type = EventType::Alert; events.push_back(e); }
	t.hitT = time;
	if (t.hp > 0)
	{
		// Responder al fuego si estaba ociosa, escoltando o avanzando en combate.
		const OrderType o = t.order.type;
		if (!t.target && !src.dead && t.armed() && !t.mother && (o == OrderType::Idle || o == OrderType::Guard || o == OrderType::AttackMove)) t.target = &src;
		return;
	}
	t.hp = 0;
	t.dead = true;
	team(t.faction).lost++;
	team(src.faction).kills++;
	e.type = EventType::Boom;
	events.push_back(e);
	if (t.mother && !winner)
	{
		winner = enemyOf(t.faction);
		e.type = EventType::Win;
		e.faction = *winner;
		events.push_back(e);
	}
}

void Sim::separate()
{
	for (size_t i = 0; i < ships.size(); i++)
	{
		Ship& a = *ships[i];
		for (size_t j = i + 1; j < ships.size(); j++)
		{
			Ship& b = *ships[j];
			const double min = (a.radius + b.radius) * 0.95;
			const Vec3 v = b.pos - a.pos;
			if (std::abs(v.x) > min || std::abs(v.z) > min) continue;
			const double d2 = v.lengthSq();
			if (d2 >= min * min) continue;
			const double root = std::sqrt(d2), d = root != 0 ? root : 0.01;
			const double push = (min - d) * 0.25;
			const double ma = a.radius * a.radius * a.radius, mb = b.radius * b.radius * b.radius;
			const double wa = mb / (ma + mb), wb = ma / (ma + mb);
			const Vec3 n = d2 < 0.01 ? Vec3(1, 0, 0) : Vec3(v.x / d, v.y / d, v.z / d);
			a.pos = {a.pos.x - n.x * push * wa, a.pos.y - n.y * push * wa, a.pos.z - n.z * push * wa};
			b.pos = {b.pos.x + n.x * push * wb, b.pos.y + n.y * push * wb, b.pos.z + n.z * push * wb};
		}
		for (const Asteroid& r : asteroids)
		{
			const double min = r.radius + a.radius * 0.8;
			if (a.pos.distSq(r.pos) >= min * min) continue;
			const Vec3 v = a.pos - r.pos;
			const double len = v.length(), d = len != 0 ? len : 1;
			a.pos += v * (((min - d) / d) * 0.3);
		}
	}
}

void Sim::updateVision()
{
	for (Ship* s : ships)
	{
		const Faction f = enemyOf(s->faction);
		bool seen = false;
		for (const Ship* e : ships)
		{
			if (e->faction != f) continue;
			const double R = sensorRange(e->type, e->def->size);
			if (e->pos.distSq(s->pos) < R * R) { seen = true; break; }
		}
		s->seen[static_cast<size_t>(f)] = seen;
	}
}
} // namespace gi
