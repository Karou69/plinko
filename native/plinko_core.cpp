// Plinko Imperium: Reaktor — natywny rdzeń fizyki C++20.
//
// Gorąca ścieżka: grawitacja, ściany i kolizje kulek z kołkami.
// Ten sam kod kompiluje się:
//  - do WebAssembly (NDK clang, target wasm32) i działa w WebView gry,
//  - natywnie na hosta do testów i benchmarku (PLINKO_HOST_TEST).
// UI, kontrakty i ekonomia zostają w JS; przy braku WASM gra używa fallbacku JS.
//
// Układ pamięci jest celowo prosty i bez alokacji w kroku fizyki:
// stałe tablice kulek i kołków, eksportowane wskaźniki do pamięci liniowej WASM.

// Freestanding: bez nagłówków STL, żeby ten sam plik kompilował się do wasm32 -nostdlib.
using int32_t = int;

namespace {

constexpr int kMaxBalls = 256;
constexpr int kMaxPegs = 192;

struct Ball {
  float x, y, vx, vy, r, restitution, gravity_mult;
  int32_t active;
  int32_t peg_hits;
  // P1 pola lokalne: dokładane na końcu, żeby stare offsety JS zostały stabilne.
  int32_t field_inside;
  int32_t field_hits;
  float field_time;
  float field_cooldown;
  // Anti-stuck: pionowe kontakty z kołkiem przy vx~0 (balans na kołku).
  int32_t vertical_contacts;
};

struct Peg {
  float x, y, r;
};

Ball g_balls[kMaxBalls];
Peg g_pegs[kMaxPegs];
int g_ball_count = 0;
int g_peg_count = 0;
// Pole lokalne P1: 0=brak, 1=lepki ładunek, 2=zwierciadło, 3=studnia.
int g_field_type = 0;
float g_field_x0 = 0, g_field_x1 = 0, g_field_y0 = 0, g_field_y1 = 0;
float g_field_direction = 1.0f;
float g_field_heat = 0.0f;

inline float clampf(float v, float lo, float hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

}  // namespace

extern "C" {

__attribute__((visibility("default"))) Ball* plinko_balls_ptr() { return g_balls; }
__attribute__((visibility("default"))) Peg* plinko_pegs_ptr() { return g_pegs; }
__attribute__((visibility("default"))) int plinko_max_balls() { return kMaxBalls; }
__attribute__((visibility("default"))) int plinko_max_pegs() { return kMaxPegs; }
__attribute__((visibility("default"))) int plinko_ball_stride() { return (int)sizeof(Ball); }
__attribute__((visibility("default"))) int plinko_peg_stride() { return (int)sizeof(Peg); }

__attribute__((visibility("default"))) void plinko_set_field(int type, float x0, float x1,
                                                              float y0, float y1, float direction, float heat) {
  g_field_type = type < 0 || type > 3 ? 0 : type;
  g_field_x0 = x0; g_field_x1 = x1; g_field_y0 = y0; g_field_y1 = y1;
  g_field_direction = direction < 0 ? -1.0f : 1.0f;
  g_field_heat = heat;
}

__attribute__((visibility("default"))) void plinko_set_counts(int balls, int pegs) {
  g_ball_count = balls < 0 ? 0 : (balls > kMaxBalls ? kMaxBalls : balls);
  g_peg_count = pegs < 0 ? 0 : (pegs > kMaxPegs ? kMaxPegs : pegs);
}

// Jeden krok fizyki dla wszystkich aktywnych kulek.
// gravity: bazowa grawitacja px/s^2; magnetic_accel: dryf boczny px/s^2;
// width: szerokość planszy w jednostkach logicznych gry (420).
// Zwraca łączną liczbę trafień kołków w tym kroku.
__attribute__((visibility("default"))) int plinko_step(float dt, float gravity,
                                                         float magnetic_accel,
                                                         float width) {
  int total_hits = 0;
  for (int i = 0; i < g_ball_count; ++i) {
    Ball& b = g_balls[i];
    b.peg_hits = 0;
    b.field_hits = 0;
    if (!b.active) continue;
    if (g_field_type != 0) {
      const bool inside = b.x >= g_field_x0 && b.x <= g_field_x1 &&
                          b.y >= g_field_y0 && b.y <= g_field_y1;
      b.field_cooldown -= dt;
      if (b.field_cooldown < 0) b.field_cooldown = 0;
      if (inside && !b.field_inside && b.field_cooldown <= 0) {
        b.field_cooldown = 1.1f;
        b.field_hits += 1;
        if (g_field_type == 2) b.vx = -b.vx * 0.62f + g_field_direction * 8.0f;
      }
      if (inside) {
        b.field_time += dt;
        if (g_field_type == 1) {
          const bool hot = g_field_heat >= 75.0f;
          const bool camped = b.field_time > 0.9f;
          const float damp_x = 1.0f - (hot || camped ? 0.45f : 1.2f) * dt;
          const float damp_y = 1.0f - (hot ? 0.35f : camped ? 0.4f : 0.9f) * dt;
          b.vx *= damp_x > 0.9f ? damp_x : 0.9f;
          b.vy *= damp_y > 0.94f ? damp_y : 0.94f;
          b.vx += g_field_direction * (camped ? -26.0f : 14.0f) * dt;
        } else if (g_field_type == 3) {
          const float center_x = (g_field_x0 + g_field_x1) * 0.5f;
          b.vx += (center_x - b.x) * 4.0f * g_field_direction * dt;
          b.vy += (353.0f - b.y) * 0.35f * g_field_direction * dt;
        } else if (g_field_type == 2) {
          b.vx += g_field_direction * 30.0f * dt;
        }
      }
      b.field_inside = inside ? 1 : 0;
    } else {
      b.field_inside = 0;
    }
    b.vy += gravity * b.gravity_mult * dt;
    b.vx += magnetic_accel * dt;
    // Lekkie tłumienie poziome, zgodne z fallbackiem JS.
    const float damp = 1.0f - 0.06f * dt;
    b.vx *= damp > 0.9f ? damp : 0.9f;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const float left = b.r + 8.0f;
    const float right = width - b.r - 8.0f;
    if (b.x < left) { b.x = left; b.vx = __builtin_fabsf(b.vx) * 0.72f; }
    if (b.x > right) { b.x = right; b.vx = -__builtin_fabsf(b.vx) * 0.72f; }
    if (b.y < b.r + 34.0f) { b.y = b.r + 34.0f; b.vy = __builtin_fabsf(b.vy) * 0.5f; }

    for (int j = 0; j < g_peg_count; ++j) {
      const Peg& p = g_pegs[j];
      const float dx = b.x - p.x;
      const float dy = b.y - p.y;
      const float min_dist = b.r + p.r;
      const float d2 = dx * dx + dy * dy;
      if (d2 <= 0.0f || d2 >= min_dist * min_dist) continue;
      const float d = __builtin_sqrtf(d2);
      const float nx = dx / d;
      const float ny = dy / d;
      b.x = p.x + nx * min_dist;
      b.y = p.y + ny * min_dist;
      const float dot = b.vx * nx + b.vy * ny;
      if (dot < 0.0f) {
        const float k = (1.0f + b.restitution) * dot;
        b.vx -= k * nx;
        b.vy -= k * ny;
      }
      // Anti-stuck, parytet z JS slideOffTop: wolna kulka na górnej
      // półkuli kołka dostaje ślizg styczny przy KAŻDYM kontakcie.
      // Poprzedni warunek (ny<-0.72, |vx|<30, 2 kontakty) przepuszczał
      // kulki odbijające się w dolinie między kołkami sekundami —
      // symulacja JS tego nie widziała, telefon (WASM) tak (Kamil).
      const float sp2 = b.vx * b.vx + b.vy * b.vy;
      if (ny < -0.55f && sp2 < 3600.0f) {
        const float side = nx > 0.04f ? 1.0f : nx < -0.04f ? -1.0f
                           : (b.x < width * 0.5f ? -1.0f : 1.0f);
        if (__builtin_fabsf(b.vx) < 48.0f) b.vx = side * 48.0f;
        if (b.vy < 26.0f) b.vy = 26.0f;
        b.vertical_contacts = 0;
      }
      b.peg_hits += 1;
      total_hits += 1;
    }
    b.x = clampf(b.x, left, right);
  }
  return total_hits;
}

}  // extern "C"

#ifdef PLINKO_HOST_TEST
#include <cstdio>
#include <chrono>

int main() {
  // Plansza testowa: siatka kołków jak w grze.
  int pegs = 0;
  const float rows[] = {118, 218, 326, 448, 548};
  for (int row = 0; row < 5; ++row) {
    const float offset = (row % 2) ? 28.0f : 0.0f;
    for (float x = 48 + offset; x <= 372 && pegs < kMaxPegs; x += 56) {
      g_pegs[pegs++] = {x, rows[row], 5.0f};
    }
  }
  constexpr int kBalls = 200;
  for (int i = 0; i < kBalls; ++i) {
    g_balls[i] = {60.0f + (i % 20) * 16.0f, 54.0f + (i / 20) * 4.0f,
                  (i % 7 - 3) * 22.0f, 60.0f, 9.0f, 0.72f, 1.0f, 1, 0};
  }
  plinko_set_counts(kBalls, pegs);
  long hits = 0;
  const auto t0 = std::chrono::steady_clock::now();
  constexpr int kSteps = 120 * 20;  // 20 sekund przy 120 Hz
  for (int s = 0; s < kSteps; ++s) {
    hits += plinko_step(1.0f / 120.0f, 620.0f, 0.0f, 420.0f);
    // Zawracaj kulki, które spadły, żeby obciążenie było stałe.
    for (int i = 0; i < kBalls; ++i) {
      if (g_balls[i].y > 612.0f) { g_balls[i].y = 54.0f; g_balls[i].vy = 60.0f; }
    }
  }
  const auto t1 = std::chrono::steady_clock::now();
  const double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
  std::printf("native core: %d balls, %d pegs, %d steps, %ld peg hits, %.2f ms total, %.4f ms/step\n",
              kBalls, pegs, kSteps, hits, ms, ms / kSteps);
  if (hits <= 0) { std::printf("FAIL: no peg hits\n"); return 1; }
  for (int i = 0; i < kBalls; ++i) {
    if (!(g_balls[i].x >= 0 && g_balls[i].x <= 420)) { std::printf("FAIL: ball out of bounds\n"); return 1; }
  }
  std::printf("OK\n");
  return 0;
}
#endif
