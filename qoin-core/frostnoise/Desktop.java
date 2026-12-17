package me.qoin.pq;
import java.awt.*;
import java.nio.file.*;
import javax.swing.*;
import java.util.*;
public final class Desktop {
 public static void main(String[] args)throws Exception{
  if(args.length>0){
   if(args[0].equals("rotate-peer")||args[0].equals("repin-peer")){Rotation.main(args);return;}
   if(args[0].equals("serve")||args[0].equals("verify-chain")){if(args[0].equals("verify-chain"))args[0]="verify";Peer.main(args);}
   else if(args[0].equals("registry"))Frostnoise.main(Arrays.copyOfRange(args,1,args.length));
   else Headless.main(args);
   return;
  }
  SwingUtilities.invokeLater(Desktop::open);
 }
 static void open(){
  JFrame f=new JFrame("Frostoise  /  Qclouds  •  LAB12");
  f.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
  JPanel p=new JPanel(new BorderLayout(12,24));p.setBorder(BorderFactory.createEmptyBorder(28,30,28,30));
  p.setBackground(new Color(0x091b22));
  JLabel title=new JLabel("Frostoise   /   Qclouds");title.setForeground(new Color(0x9deac4));title.setFont(new Font("SansSerif",Font.BOLD,28));
  p.add(title,BorderLayout.NORTH);
  JTextArea out=new JTextArea("PRIVATE LAB12   /   NO REAL FUNDS\n\nOpen a .fqc chain or .qnote recording.\nVerification runs locally. No wallet credentials are needed.");
  out.setFont(new Font("Monospaced",0,15));out.setLineWrap(true);out.setWrapStyleWord(true);out.setEditable(false);
  out.setBackground(p.getBackground());out.setForeground(Color.WHITE);p.add(new JScrollPane(out));
  JButton btn=new JButton("Open and verify…");btn.setFont(new Font("SansSerif",Font.BOLD,16));
  p.add(btn,BorderLayout.SOUTH);
  btn.addActionListener(event->{
   JFileChooser chooser=new JFileChooser();
   if(chooser.showOpenDialog(f)!=JFileChooser.APPROVE_OPTION)return;
   Path path=chooser.getSelectedFile().toPath();btn.setEnabled(false);out.setText("Reconstructing audio and checking signatures…");
   new SwingWorker<String,Void>(){
    protected String doInBackground()throws Exception{
     if(path.toString().endsWith(".qnote")){
      byte[] n=Headless.bounded(path);
      Lab.ok(Qclouds.valid(n,Lab.now()));
      return "Local note verified • 156 seconds\n"+Frost.MODES[Frost.mode(Qclouds.recipe(n))]+" Hz\nNo chain reward implied.";
     }
     Lab s=Lab.replay(Peer.read(path));return s.summary()+"\n\nFull tip\n"+s.tip();
    }
    protected void done(){try{out.setText(get());}catch(Exception e){out.setText("Rejected. Choose a valid LAB12 chain or signed Qclouds note.");}btn.setEnabled(true);}
   }.execute();
  });
  f.setContentPane(p);f.setSize(690,460);f.setLocationRelativeTo(null);f.setVisible(true);
 }
}
