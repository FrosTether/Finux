package main
import("os";"os/exec";"path/filepath";"fmt")
func main(){
 p,e:=os.Executable();if e!=nil{panic(e)}
 cmd:=exec.Command("java",append([]string{"-jar",filepath.Join(filepath.Dir(p),"Frostoise.jar")},os.Args[1:]...)...)
 cmd.Stdin=os.Stdin;cmd.Stdout=os.Stdout;cmd.Stderr=os.Stderr
 if e=cmd.Run();e!=nil{fmt.Fprintln(os.Stderr,"Frostoise requires Java 17+.",e);os.Exit(1)}
}
