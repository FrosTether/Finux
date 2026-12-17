#include "omega_money.hpp"
#include <iostream>
#include <limits>
using namespace qoin::omega;
static void check(bool ok) { if (!ok) throw std::runtime_error("self-test failed"); }
template<class F> static void rejects(F fn) {
    bool rejected=false;
    try { fn(); } catch(const std::exception&) { rejected=true; }
    check(rejected);
}
static void tests() {
    check(cap > std::numeric_limits<std::uint64_t>::max());
    check(format(cap)=="33000000.082419910000");
    check(reward(0)==initial && reward(cap)==0 && reward(cap-1)==1);
    check(reward(cap-amount("1000000000000000"))==tail);
    for (unsigned i=0;i<=10000;++i) {
        amount issued=cap*i/10000;
        auto r=reward(issued);
        check(decode(encode(issued))==issued);
        check(parse_atoms(issued.str())==issued);
        check(next_issued(issued,r)<=cap);
        if (i) check(r<=reward(cap*(i-1)/10000));
    }
    check(next_issued(cap-1,1)==cap);
    rejects([]{next_issued(cap-1,2);});
    rejects([]{reward(cap+1);});
    rejects([]{encode(cap+1);});
    rejects([]{wire_amount raw;raw.fill(255);decode(raw);});
    for (const char* s:{"","-1","+1","00","1.0"," 1","33000000082419910001"})
        rejects([s]{parse_atoms(s);});
    std::cout << "PASS: native monetary reference; 10001 issuance points, encoding and rejection tests\n";
}
int main(int argc,char**argv) {
    try {
        if (argc==2 && std::string_view(argv[1])=="self-test") tests();
        else if (argc==2 && std::string_view(argv[1])=="status")
            std::cout<<"OMEGA-NATIVE-REFERENCE-NO-FUNDS\ncap="<<format(cap)<<"\ninitial="<<format(initial)<<"\nblock_seconds="<<block_seconds<<"\n";
        else if(argc==3 && std::string_view(argv[1])=="reward")
            std::cout<<reward(parse_atoms(argv[2])).str()<<'\n';
        else {std::cerr<<"Usage: qoin-omega-money {status|self-test|reward ISSUED_ATOMS}\n";return 2;}
        return 0;
    } catch(const std::exception& e) {std::cerr<<e.what()<<'\n';return 1;}
}
