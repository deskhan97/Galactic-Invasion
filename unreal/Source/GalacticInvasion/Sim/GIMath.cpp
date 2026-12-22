#include "GIMath.h"

#include <algorithm>

namespace gi
{
Quat Quat::facing(const Vec3& dir, const Vec3& up)
{
	Vec3 z = dir;
	if (z.lengthSq() == 0) z.z = 1;
	z = z.normalized();
	Vec3 x = up.cross(z);
	if (x.lengthSq() == 0)
	{
		if (std::abs(up.z) == 1) z.x += 0.0001;
		else z.z += 0.0001;
		z = z.normalized();
		x = up.cross(z);
	}
	x = x.normalized();
	const Vec3 y = z.cross(x);

	Quat q;
	const double trace = x.x + y.y + z.z;
	if (trace > 0)
	{
		const double s = 0.5 / std::sqrt(trace + 1.0);
		q.w = 0.25 / s; q.x = (y.z - z.y) * s; q.y = (z.x - x.z) * s; q.z = (x.y - y.x) * s;
	}
	else if (x.x > y.y && x.x > z.z)
	{
		const double s = 2.0 * std::sqrt(1.0 + x.x - y.y - z.z);
		q.w = (y.z - z.y) / s; q.x = 0.25 * s; q.y = (y.x + x.y) / s; q.z = (z.x + x.z) / s;
	}
	else if (y.y > z.z)
	{
		const double s = 2.0 * std::sqrt(1.0 + y.y - x.x - z.z);
		q.w = (z.x - x.z) / s; q.x = (y.x + x.y) / s; q.y = 0.25 * s; q.z = (z.y + y.z) / s;
	}
	else
	{
		const double s = 2.0 * std::sqrt(1.0 + z.z - x.x - y.y);
		q.w = (x.y - y.x) / s; q.x = (z.x + x.z) / s; q.y = (z.y + y.z) / s; q.z = 0.25 * s;
	}
	return q;
}

void Quat::rotateTowards(const Quat& to, double step)
{
	const double d = x * to.x + y * to.y + z * to.z + w * to.w;
	const double angle = 2 * std::acos(std::abs(std::max(-1.0, std::min(1.0, d))));
	if (angle == 0) return;
	const double t = std::min(1.0, step / angle);
	if (t == 0) return;
	if (t == 1) { *this = to; return; }

	double c = w * to.w + x * to.x + y * to.y + z * to.z;
	Quat b = to;
	if (c < 0) { b.w = -b.w; b.x = -b.x; b.y = -b.y; b.z = -b.z; c = -c; }
	if (c >= 1.0) return;

	const double s2 = 1.0 - c * c;
	double ra = 1 - t, rb = t;
	const bool nearly = s2 <= std::numeric_limits<double>::epsilon();
	if (!nearly)
	{
		const double s = std::sqrt(s2), half = std::atan2(s, c);
		ra = std::sin((1 - t) * half) / s;
		rb = std::sin(t * half) / s;
	}
	w = w * ra + b.w * rb; x = x * ra + b.x * rb; y = y * ra + b.y * rb; z = z * ra + b.z * rb;
	if (nearly)
	{
		const double k = 1 / std::sqrt(x * x + y * y + z * z + w * w);
		x *= k; y *= k; z *= k; w *= k;
	}
}

Vec3 Quat::rotate(const Vec3& v) const
{
	const double tx = 2 * (y * v.z - z * v.y);
	const double ty = 2 * (z * v.x - x * v.z);
	const double tz = 2 * (x * v.y - y * v.x);
	return {v.x + w * tx + y * tz - z * ty, v.y + w * ty + z * tx - x * tz, v.z + w * tz + x * ty - y * tx};
}
} // namespace gi
