#include "plusminus/raster.hpp"
#include <iostream>
#include <limits>
#include <stdexcept>
using namespace plusminus;
static void check(bool ok) { if (!ok) throw std::runtime_error("check failed"); }
template<class F> void reject(F f) {
    try { f(); } catch (const std::runtime_error&) { return; }
    throw std::runtime_error("invalid input accepted");
}
int main() {
    const auto frame = makeRaster(3, 1, {0, 0x1234, 65535});
    check(frame.width == 3 && frame.height == 1);
    check(rasterBase64(frame) == "AAA0Ev//");
    check(rasterBase64(makeRaster(1, 1, {0x0102})) == "AgE=");
    check(rasterBase64(makeRaster(2, 1, {0x0102, 0x0304})) == "AgEEAw==");
    check(rasterJson(std::nullopt) == "null");
    check(rasterBase64(makeRaster(900, 600, std::vector<double>(540000, 1024))).size() == 1440000);
    const auto nan = std::numeric_limits<double>::quiet_NaN();
    const auto inf = std::numeric_limits<double>::infinity();
    for (double n : {0.0, -1.0, 1.5, 4097.0, inf, nan}) reject([&]{makeRaster(n, 1, {0});});
    for (double n : {-1.0, 1.5, 65536.0, inf, nan}) reject([&]{makeRaster(1, 1, {n});});
    reject([]{makeRaster(900, 601, {});});
    reject([]{makeRaster(2, 1, {0});});
    check(seriesJson(makeSeries(2, {0, 1, 2, 3})) == "{\"version\":1,\"stride\":2,\"values\":[0,1,2,3]}");
    reject([]{makeSeries(2, {0, 1, 2});});
    reject([&]{makeSeries(1, {nan});});
    reject([]{makeSeries(17, {0});});
    reject([]{makeSeries(1, std::vector<double>(8193));});
    std::cout << "raster_transport_smoke passed\n";
}
