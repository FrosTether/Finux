// Offline primitive test; not a privacy protocol or wallet.
#include <openssl/evp.h>
#include <openssl/crypto.h>
#include <memory>
#include <vector>
#include <iostream>
#include <stdexcept>
using Key=std::unique_ptr<EVP_PKEY,decltype(&EVP_PKEY_free)>;
using Ctx=std::unique_ptr<EVP_PKEY_CTX,decltype(&EVP_PKEY_CTX_free)>;
using Md=std::unique_ptr<EVP_MD_CTX,decltype(&EVP_MD_CTX_free)>;
static void require(bool ok) {if(!ok) throw std::runtime_error("PQ primitive test failed");}
static Key generate(const char* name) {
    Ctx ctx(EVP_PKEY_CTX_new_from_name(nullptr,name,nullptr),EVP_PKEY_CTX_free);
    EVP_PKEY* p=nullptr;
    require(ctx && EVP_PKEY_keygen_init(ctx.get())==1 && EVP_PKEY_keygen(ctx.get(),&p)==1);
    return Key(p,EVP_PKEY_free);
}
int main() {
    try {
        auto sign=generate("ML-DSA-87");
        unsigned char msg[]="FINUX/QOIN/OMEGA/TEST/v1";
        Md s(EVP_MD_CTX_new(),EVP_MD_CTX_free);
        require(s && EVP_DigestSignInit_ex(s.get(),nullptr,nullptr,nullptr,nullptr,sign.get(),nullptr)==1);
        size_t n=0;
        require(EVP_DigestSign(s.get(),nullptr,&n,msg,sizeof(msg))==1);
        std::vector<unsigned char> sig(n);
        require(EVP_DigestSign(s.get(),sig.data(),&n,msg,sizeof(msg))==1);
        sig.resize(n);
        auto verify=[&](){
            Md v(EVP_MD_CTX_new(),EVP_MD_CTX_free);
            require(v && EVP_DigestVerifyInit_ex(v.get(),nullptr,nullptr,nullptr,nullptr,sign.get(),nullptr)==1);
            return EVP_DigestVerify(v.get(),sig.data(),sig.size(),msg,sizeof(msg));
        };
        require(verify()==1);msg[0]^=1;require(verify()!=1);msg[0]^=1;
        sig[0]^=1;require(verify()!=1);
        auto kem=generate("ML-KEM-768");
        Ctx enc(EVP_PKEY_CTX_new_from_pkey(nullptr,kem.get(),nullptr),EVP_PKEY_CTX_free);
        Ctx dec(EVP_PKEY_CTX_new_from_pkey(nullptr,kem.get(),nullptr),EVP_PKEY_CTX_free);
        require(enc && dec && EVP_PKEY_encapsulate_init(enc.get(),nullptr)==1 && EVP_PKEY_decapsulate_init(dec.get(),nullptr)==1);
        size_t ctlen=0,alen=0,blen=0;
        require(EVP_PKEY_encapsulate(enc.get(),nullptr,&ctlen,nullptr,&alen)==1);
        std::vector<unsigned char> ct(ctlen);
        struct Secret { std::vector<unsigned char> v; ~Secret(){if(!v.empty()) OPENSSL_cleanse(v.data(),v.size());} } a,b;
        a.v.resize(alen);
        require(EVP_PKEY_encapsulate(enc.get(),ct.data(),&ctlen,a.v.data(),&alen)==1);
        require(EVP_PKEY_decapsulate(dec.get(),nullptr,&blen,ct.data(),ctlen)==1);
        b.v.resize(blen);
        require(EVP_PKEY_decapsulate(dec.get(),b.v.data(),&blen,ct.data(),ctlen)==1);
        require(alen==32 && blen==alen && CRYPTO_memcmp(a.v.data(),b.v.data(),alen)==0);
        ct[0]^=1;
        // ML-KEM uses implicit rejection: a modified ciphertext must not reproduce the original secret.
        require(EVP_PKEY_decapsulate(dec.get(),b.v.data(),&blen,ct.data(),ctlen)==1);
        require(blen==alen && CRYPTO_memcmp(a.v.data(),b.v.data(),alen)!=0);
        std::cout<<"PASS: ML-DSA-87 signature and tamper rejection; ML-KEM-768 encapsulation and implicit rejection\n";
        return 0;
    } catch(const std::exception& e) {std::cerr<<e.what()<<'\n';return 1;}
}
