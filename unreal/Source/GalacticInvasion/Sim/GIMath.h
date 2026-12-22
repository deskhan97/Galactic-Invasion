// Matemática mínima de la simulación. C++ estándar: no depende de Unreal.
// Ejes de la simulación: X derecha, Y arriba, Z delante (diestro), 1 unidad = 1 m.
// Las operaciones siguen el mismo orden que Three.js para poder comparar ambas versiones número a número.
#pragma once

#include <cmath>
#include <cstdint>
#include <limits>

namespace gi
{
constexpr double kPi = 3.14159265358979323846;
constexpr double kInf = std::numeric_limits<double>::infinity();

struct Vec3
{
	double x = 0, y = 0, z = 0;

	Vec3() = default;
	Vec3(double inX, double inY, double inZ) : x(inX), y(inY), z(inZ) {}

	Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
	Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
	Vec3 operator*(double k) const { return {x * k, y * k, z * k}; }
	Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }

	double dot(const Vec3& o) const { return x * o.x + y * o.y + z * o.z; }
	Vec3 cross(const Vec3& o) const { return {y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x}; }
	double lengthSq() const { return x * x + y * y + z * z; }
	double length() const { return std::sqrt(lengthSq()); }
	double distSq(const Vec3& o) const { return (*this - o).lengthSq(); }
	double dist(const Vec3& o) const { return std::sqrt(distSq(o)); }
	Vec3 over(double k) const { return *this * (1 / k); }
	Vec3 normalized() const { const double l = length(); return over(l != 0 ? l : 1); }
	Vec3 withLength(double l) const { return normalized() * l; }
	Vec3 lerp(const Vec3& o, double a) const { return {x + (o.x - x) * a, y + (o.y - y) * a, z + (o.z - z) * a}; }
};

inline const Vec3 kUp{0, 1, 0};

struct Quat
{
	double x = 0, y = 0, z = 0, w = 1;

	// Orientación cuyo eje Z (delante) apunta a dir.
	static Quat facing(const Vec3& dir, const Vec3& up);
	void rotateTowards(const Quat& to, double step);
	Vec3 rotate(const Vec3& v) const;
};

// Generador mulberry32: misma secuencia que la versión web.
class Rng
{
public:
	explicit Rng(uint32_t seed) : a(seed) {}
	double operator()()
	{
		a += 0x6d2b79f5u;
		uint32_t t = (a ^ (a >> 15)) * (1u | a);
		t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
		return (t ^ (t >> 14)) / 4294967296.0;
	}

private:
	uint32_t a;
};
} // namespace gi
