#pragma once
#include <boost/multiprecision/cpp_int.hpp>
#include <array>
#include <cstdint>
#include <stdexcept>
#include <string>
#include <string_view>
#include <algorithm>

namespace qoin::omega {
using amount = boost::multiprecision::uint128_t;
inline const amount cap{"33000000082419910000"};
inline const amount initial{"13375000000000"};
inline const amount tail{"2250000000000"};
inline constexpr std::uint32_t block_seconds = 300;
inline constexpr unsigned decimals = 12;
inline amount parse_atoms(std::string_view text) {
    if (text.empty() || text.size() > 20 || (text.size()>1 && text[0]=='0'))
        throw std::invalid_argument("noncanonical atomic amount");
    amount n = 0;
    for (char c : text) {
        if (c < '0' || c > '9') throw std::invalid_argument("invalid atomic amount");
        n = n*10 + unsigned(c-'0');
        if (n > cap) throw std::out_of_range("above cap");
    }
    return n;
}
inline amount reward(const amount& issued) {
    if (issued > cap) throw std::out_of_range("issued above cap");
    const amount remaining = cap-issued;
    const amount proportional = initial*remaining/cap; // product < 2^128
    return std::min(remaining, std::max(tail, proportional));
}
inline amount next_issued(const amount& issued, const amount& minted) {
    if (minted > reward(issued)) throw std::out_of_range("subsidy exceeded");
    return issued+minted; // fees never count as minted
}
using wire_amount = std::array<std::uint8_t,16>;
inline wire_amount encode(amount n) {
    if (n > cap) throw std::out_of_range("above cap");
    wire_amount out{};
    for (std::size_t i=out.size(); i>0; --i) {
        out[i-1] = static_cast<std::uint8_t>(n & 255);
        n >>= 8;
    }
    return out;
}
inline amount decode(const wire_amount& raw) {
    amount n=0;
    for (auto b : raw) n=(n<<8)|b;
    if (n>cap) throw std::out_of_range("above cap");
    return n;
}
inline std::string format(const amount& n) {
    if (n>cap) throw std::out_of_range("above cap");
    std::string s=n.str();
    if (s.size()<=decimals) s.insert(0,decimals+1-s.size(),'0');
    s.insert(s.size()-decimals,1,'.');
    return s;
}
} // namespace qoin::omega
