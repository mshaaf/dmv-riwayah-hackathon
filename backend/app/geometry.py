import math

def angle_deg(a, b, c) -> float:
    """Interior angle at b formed by points a-b-c (2D), in degrees."""
    bax, bay = a[0] - b[0], a[1] - b[1]
    bcx, bcy = c[0] - b[0], c[1] - b[1]
    na = math.hypot(bax, bay)
    nc = math.hypot(bcx, bcy)
    if na == 0 or nc == 0:
        return 0.0
    cos = (bax * bcx + bay * bcy) / (na * nc)
    cos = max(-1.0, min(1.0, cos))
    return math.degrees(math.acos(cos))

def line_angle_deg(p, q) -> float:
    """Unsigned angle of vector p->q vs +x axis, 0..180 degrees."""
    return abs(math.degrees(math.atan2(q[1] - p[1], q[0] - p[0])))

def signed_line_angle_deg(p, q) -> float:
    """Signed angle of vector p->q vs +x axis, -180..180 degrees (0 if p == q)."""
    return math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))

def speed_series(points, fps) -> list[float]:
    """Euclidean speed between consecutive (x, y) points, in units/second."""
    out = []
    for i in range(1, len(points)):
        dx = points[i][0] - points[i - 1][0]
        dy = points[i][1] - points[i - 1][1]
        out.append(math.hypot(dx, dy) * fps)
    return out
