#pragma once
// Experimental WNA1 PoRW reference. Not an activated consensus suite.
#include <array>
#include <cstdint>
#include <vector>
#include <stdexcept>
#include <algorithm>
#include <openssl/evp.h>
#include <openssl/crypto.h>
namespace porw {
using Bytes=std::vector<uint8_t>;
using Digest=std::array<uint8_t,64>;
inline constexpr int quarter[]={0,50,101,151,201,251,302,352,402,452,502,553,603,653,703,753,803,853,903,953,1003,1053,1102,1152,1202,1252,1301,1351,1401,1450,1499,1549,1598,1647,1697,1746,1795,1844,1893,1942,1990,2039,2088,2136,2185,2233,2282,2330,2378,2426,2474,2522,2570,2617,2665,2712,2760,2807,2854,2901,2948,2995,3042,3088,3135,3181,3228,3274,3320,3366,3411,3457,3503,3548,3593,3638,3683,3728,3773,3817,3862,3906,3950,3994,4038,4081,4125,4168,4212,4255,4297,4340,4383,4425,4467,4509,4551,4593,4634,4676,4717,4758,4799,4840,4880,4920,4960,5000,5040,5080,5119,5158,5197,5236,5274,5313,5351,5389,5427,5464,5501,5539,5575,5612,5649,5685,5721,5757,5793,5828,5863,5898,5933,5968,6002,6036,6070,6104,6137,6170,6203,6236,6268,6300,6333,6364,6396,6427,6458,6489,6519,6550,6580,6610,6639,6669,6698,6726,6755,6783,6811,6839,6867,6894,6921,6948,6974,7001,7027,7052,7078,7103,7128,7152,7177,7201,7225,7248,7272,7295,7317,7340,7362,7384,7405,7427,7448,7469,7489,7509,7529,7549,7568,7588,7606,7625,7643,7661,7679,7696,7713,7730,7746,7763,7779,7794,7809,7825,7839,7854,7868,7882,7895,7909,7921,7934,7946,7959,7970,7982,7993,8004,8014,8025,8035,8044,8054,8063,8071,8080,8088,8096,8103,8111,8117,8124,8130,8136,8142,8147,8153,8157,8162,8166,8170,8173,8177,8180,8182,8184,8186,8188,8190,8191,8191,8192,8192};
static_assert(sizeof(quarter)/sizeof(int)==257);
inline constexpr unsigned tones[]={174,285,396,417,528,639,741,852,963};
inline Bytes domain(const char* tag) {
    const char prefix[]="FINUX/WAVENOTE/PORW/V1";
    Bytes b(prefix,prefix+sizeof(prefix));
    while(*tag) b.push_back(static_cast<uint8_t>(*tag++));
    b.push_back(0); return b;
}
template<class T> inline void append(Bytes& b,const T& x){b.insert(b.end(),x.begin(),x.end());}
inline Digest hash(const Bytes& b){
    Digest out{}; unsigned int n=0;
    if(EVP_Digest(b.data(),b.size(),out.data(),&n,EVP_sha3_512(),nullptr)!=1 || n!=out.size()) throw std::runtime_error("SHA3 failure");
    return out;
}
inline Digest seed(const Bytes& h){
    const Bytes magic={'W','N','A','1',0,1};
    if(h.size()!=192 || !std::equal(magic.begin(),magic.end(),h.begin())) throw std::invalid_argument("WNA1");
    auto b=domain("seed"); b.insert(b.end(),h.begin(),h.end()-8);return hash(b);
}
inline Bytes pcm(const Digest& s){
    uint64_t v=0;for(int i=0;i<8;++i)v=(v<<8)|s[i];
    uint32_t phase=0;for(int i=8;i<12;++i)phase=(phase<<8)|s[i];
    uint32_t step=static_cast<uint32_t>((uint64_t(tones[v%9])<<32)/8000);
    Bytes b;b.reserve(16000);
    for(int i=0;i<8000;++i){
        unsigned idx=phase>>22,q=idx/256,j=idx%256;
        int sample=q==0?quarter[j]:q==1?quarter[256-j]:q==2?-quarter[j]:-quarter[256-j];
        uint16_t u=static_cast<uint16_t>(sample);b.push_back(u&255);b.push_back(u>>8);phase+=step;
    }return b;
}
inline Digest commitment(const Bytes& h){auto s=seed(h);auto b=domain("pcm");append(b,s);append(b,pcm(s));return hash(b);}
inline Bytes work_input(const Bytes& h){auto b=domain("work");append(b,h);append(b,commitment(h));return b;}
using Target=std::array<uint8_t,32>;
// Caller must independently validate header context and derive expected target.
template<class Pow> bool verify(const Bytes& h,const Digest& claimed,const Target& target,Pow pow){
    try{
        if(std::all_of(target.begin(),target.end(),[](uint8_t x){return x==0;}))return false;
        auto c=commitment(h);if(CRYPTO_memcmp(c.data(),claimed.data(),c.size())!=0)return false;
        auto b=domain("work");append(b,h);append(b,c);
        Target result=pow(b);return result<=target;
    }catch(...){return false;}
}
}
