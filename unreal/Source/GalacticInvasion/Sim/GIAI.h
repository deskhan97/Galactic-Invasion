// IA estratégica: economía, composición de flota, defensa y oleadas de ataque.
// Solo conoce la posición de lo que ven sus sensores (y dónde está la base enemiga).
#pragma once

#include "GISim.h"

namespace gi
{
class AI
{
public:
	AI(Sim& inSim, Faction faction, Level level);
	void update(double dt);

private:
	using Fleet = std::vector<Ship*>;
	void production(const Fleet& army, int collectors);
	void war(const Fleet& army, const Fleet& mine);
	void retreat();
	void gather(const Fleet& list);

	Sim& sim;
	Faction f, enemy;
	const LevelDef& def;
	double timer = 2;
	int waveSize;
	int wavePop = 0;
	Fleet wave;
	bool defending = false;
};
} // namespace gi
