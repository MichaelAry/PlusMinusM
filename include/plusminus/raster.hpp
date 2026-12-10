#pragma once
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <iomanip>
#include <limits>
#include <locale>
#include <optional>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace plusminus {
inline constexpr std::size_t RasterPixelLimit = 540000;
inline constexpr std::size_t RasterDimensionLimit = 4096;
inline constexpr std::size_t SeriesValueLimit = 8192;
struct RasterFrame {
    std::size_t width, height;
    std::vector<std::uint16_t> values;
};
struct NumericSeries {
    std::size_t stride;
    std::vector<double> values;
};
inline std::size_t checkedInteger(double n, std::size_t limit) {
    if (!std::isfinite(n) || n < 1 || n > static_cast<double>(limit) || std::trunc(n) != n)
        throw std::runtime_error("Expected a positive bounded integer");
    return static_cast<std::size_t>(n);
}
inline RasterFrame makeRaster(double w, double h, const std::vector<double>& values) {
    const auto width = checkedInteger(w, RasterDimensionLimit);
    const auto height = checkedInteger(h, RasterDimensionLimit);
    if (width > RasterPixelLimit / height || values.size() != width * height)
        throw std::runtime_error("Invalid raster dimensions or value count");
    RasterFrame frame{width, height, {}};
    frame.values.reserve(values.size());
    for (double n : values) {
        if (!std::isfinite(n) || n < 0 || n > 65535 || std::trunc(n) != n)
            throw std::runtime_error("Raster values must be uint16 integers");
        frame.values.push_back(static_cast<std::uint16_t>(n));
    }
    return frame;
}
inline NumericSeries makeSeries(double stride, const std::vector<double>& values) {
    const auto s = checkedInteger(stride, 16);
    if (values.empty() || values.size() > SeriesValueLimit || values.size() % s != 0)
        throw std::runtime_error("Invalid series length");
    for (double n : values) if (!std::isfinite(n)) throw std::runtime_error("Non-finite series value");
    return {s, values};
}
inline std::string rasterBase64(const RasterFrame& frame) {
    constexpr char alphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    const auto size = frame.values.size() * 2;
    out.reserve(4 * ((size + 2) / 3));
    auto byte = [&](std::size_t i) -> unsigned {
        return (frame.values[i / 2] >> ((i % 2) * 8)) & 255u;
    };
    for (std::size_t i = 0; i < size; i += 3) {
        const unsigned a = byte(i);
        const unsigned b = i + 1 < size ? byte(i + 1) : 0;
        const unsigned c = i + 2 < size ? byte(i + 2) : 0;
        out += alphabet[a >> 2];
        out += alphabet[((a & 3) << 4) | (b >> 4)];
        out += i + 1 < size ? alphabet[((b & 15) << 2) | (c >> 6)] : '=';
        out += i + 2 < size ? alphabet[c & 63] : '=';
    }
    return out;
}
inline std::string rasterJson(const std::optional<RasterFrame>& frame) {
    if (!frame) return "null";
    return "{\"version\":1,\"width\":" + std::to_string(frame->width) +
        ",\"height\":" + std::to_string(frame->height) +
        ",\"format\":\"u16-le\",\"encoding\":\"base64\",\"data\":\"" + rasterBase64(*frame) + "\"}";
}
inline std::string seriesJson(const std::optional<NumericSeries>& series) {
    if (!series) return "null";
    std::ostringstream s;
    s.imbue(std::locale::classic());
    s << std::setprecision(std::numeric_limits<double>::max_digits10)
      << "{\"version\":1,\"stride\":" << series->stride << ",\"values\":[";
    for (std::size_t i = 0; i < series->values.size(); ++i) {
        if (i) s << ',';
        s << series->values[i];
    }
    s << "]}";
    return s.str();
}
} // namespace plusminus
