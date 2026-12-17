#include "porw.hpp"
#include <iostream>
#include <iomanip>
int main(int argc,char** argv){
    porw::Bytes h(192);h[0]='W';h[1]='N';h[2]='A';h[3]='1';h[5]=1;
    auto c=porw::commitment(h);
    if(argc==2 && std::string(argv[1])=="vector"){
        for(auto x:c)std::cout<<std::hex<<std::setw(2)<<std::setfill('0')<<unsigned(x);
        std::cout<<"\n";return 0;
    }
    auto n=h;n.back()=1;
    if(porw::commitment(n)!=c || porw::work_input(n)==porw::work_input(h))return 1;
    auto changed=h;changed[80]=1;
    if(porw::commitment(changed)==c || porw::pcm(porw::seed(h)).size()!=16000)return 2;
    porw::Target target{};target.back()=1;
    auto pass=[](const porw::Bytes&){return porw::Target{};};
    auto fail=[](const porw::Bytes&){porw::Target t{};t.back()=2;return t;};
    if(!porw::verify(h,c,target,pass)||porw::verify(h,c,target,fail)||porw::verify(h,{},target,pass)||porw::verify(h,c,{},pass))return 3;
    h.pop_back();if(porw::verify(h,c,target,pass))return 4;
    return 0;
}
