import pytest
from app.geometry import angle_deg, line_angle_deg, signed_line_angle_deg, speed_series

def test_angle_deg_right_angle():
    assert angle_deg((1, 0), (0, 0), (0, 1)) == pytest.approx(90.0)

def test_angle_deg_straight_line():
    assert angle_deg((0, 0), (0, 1), (0, 2)) == pytest.approx(180.0)

def test_angle_deg_degenerate_returns_zero():
    assert angle_deg((0, 0), (0, 0), (0, 1)) == 0.0

def test_line_angle_deg_45():
    assert line_angle_deg((0, 0), (1, 1)) == pytest.approx(45.0)

def test_line_angle_deg_horizontal():
    assert line_angle_deg((0, 0), (1, 0)) == pytest.approx(0.0)

def test_signed_line_angle_deg_positive():
    assert signed_line_angle_deg((0, 0), (1, 1)) == pytest.approx(45.0)

def test_signed_line_angle_deg_negative():
    assert signed_line_angle_deg((0, 0), (1, -1)) == pytest.approx(-45.0)

def test_signed_line_angle_deg_coincident_points():
    assert signed_line_angle_deg((0.5, 0.5), (0.5, 0.5)) == 0.0

def test_speed_series():
    pts = [(0, 0.0), (0, 0.1), (0, 0.5), (0, 0.6)]
    assert speed_series(pts, fps=10) == pytest.approx([1.0, 4.0, 1.0])
