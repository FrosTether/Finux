package main
import("fmt";"os";"os/exec";"runtime")
func main(){
url:="https://get.finux.tech/qnero/"
if len(os.Args)>2{fmt.Fprintln(os.Stderr,"Usage: qoin-portal [--lab|--version|--help]");os.Exit(2)}
if len(os.Args)==2{switch os.Args[1]{case "--lab":url="http://127.0.0.1:7832/";case "--version":fmt.Println("QOIN Portal 0.3.0-preview");return;case "--help":fmt.Println("New QOIN portal launcher; --lab opens the installed local lab. Not a wallet or miner.");return;default:fmt.Fprintln(os.Stderr,"Unknown option");os.Exit(2)}}
var c *exec.Cmd
switch runtime.GOOS{case "windows":c=exec.Command("rundll32.exe","url.dll,FileProtocolHandler",url);case "darwin":c=exec.Command("open",url);case "linux":c=exec.Command("xdg-open",url);default:fmt.Println(url);return}
if err:=c.Run();err!=nil{fmt.Fprintf(os.Stderr,"Open %s in your browser: %v\n",url,err);os.Exit(1)}
}