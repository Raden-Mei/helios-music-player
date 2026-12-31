using System;
namespace Helios{
    class Probe{
        static void Main(string[] args){
            int count=0;
            var bytes=new System.IO.MemoryStream();
            var data=new System.IO.BinaryWriter(bytes);
            data.Write(System.Text.Encoding.ASCII.GetBytes("RIFF"));
            data.Write(36+192000);
            data.Write(System.Text.Encoding.ASCII.GetBytes("WAVEfmt "));
            data.Write(16);data.Write((short)1);data.Write((short)2);data.Write(48000);data.Write(192000);data.Write((short)4);data.Write((short)16);
            data.Write(System.Text.Encoding.ASCII.GetBytes("data"));data.Write(192000);data.Write(new byte[192000]);bytes.Position=0;
            using(var silent=new System.Media.SoundPlayer(bytes))
            using(var audio=new Monitor()){
                audio.Status= x=>Console.WriteLine(x);
                audio.Audio= x=>{count++;};
                audio.Start();
                System.Threading.Thread.Sleep(300);
                if(args.Length>0)silent.PlaySync();
                System.Threading.Thread.Sleep(300);
            }
            Console.WriteLine("Buffers received: "+count);
        }
    }
}
