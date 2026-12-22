// Conversión entre la simulación (metros, Y arriba, diestro) y Unreal (cm, Z arriba, zurdo).
// Intercambiar Y y Z cambia a la vez el eje vertical y la mano, así que nada queda en espejo.
#pragma once

#include "CoreMinimal.h"
#include "Sim/GISim.h"

constexpr double GIUnitScale = 100.0;

inline FVector GIToDir(const gi::Vec3& V) { return FVector(V.x, V.z, V.y); }
inline FVector GIToWorld(const gi::Vec3& V) { return GIToDir(V) * GIUnitScale; }
inline gi::Vec3 GIToSim(const FVector& V) { return gi::Vec3(V.X / GIUnitScale, V.Z / GIUnitScale, V.Y / GIUnitScale); }
inline FString GIName(const gi::ShipDef& Def) { return FString(UTF8_TO_TCHAR(Def.name.c_str())); }

inline FLinearColor GIFactionColor(gi::Faction Faction)
{
	return Faction == gi::Faction::Human ? FLinearColor(0.07f, 0.48f, 1.0f) : FLinearColor(0.34f, 1.0f, 0.07f);
}
