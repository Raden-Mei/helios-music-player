// Compile with Library.cs and TagReader.cs. Test in a new fixture with no real audio or application profile.
using System;
using System.IO;
using System.Linq;
namespace Helios {
    static class Program {
        public static string Home;
        static void Check(bool ok,string description){
            if(!ok)throw new Exception(description);
            Console.WriteLine("PASS "+description);
        }
        static void Main(){
            Home=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"fixture-"+Guid.NewGuid().ToString("N"));
            var root=Path.Combine(Home,"audio");
            Directory.CreateDirectory(root);
            Environment.SetEnvironmentVariable("HELIOS_LIBRARY_ONLY","1");
            Environment.SetEnvironmentVariable("HELIOS_LIBRARY_ROOTS",root);
            var original=Path.Combine(root,"ZZ.wav");
            File.WriteAllBytes(original,new byte[11]);
            var before=LocalLibrary.Scan().items.Single();
            Check(LocalLibrary.Scan(true).unchanged,"unchanged scan returns summary");
            var added=Path.Combine(root,"A.wav");
            File.WriteAllBytes(added,new byte[15]);
            var after=LocalLibrary.Scan(true);
            Check(after.items.Count==2 && after.reused==1 && after.items.Find(x=>x.name=="ZZ.wav").id==before.id,"insertion preserves old id");
            File.WriteAllText(Path.Combine(root,"ZZ.SRT"),"sub");
            Check(LocalLibrary.Scan(true).items.Single(x=>x.id==before.id).sidecarName=="ZZ.SRT","added uppercase sidecar");
            File.WriteAllText(Path.Combine(root,"ZZ.lrc"),"aaa");
            Check(LocalLibrary.Scan(true).items.Single(x=>x.id==before.id).sidecarName=="ZZ.lrc","lrc takes priority");
            File.WriteAllText(Path.Combine(root,"ZZ.lrc"),"bbbbb");
            LocalLibrary.Scan(true);
            string name;
            Check(LocalLibrary.ReadLyrics(before.id,out name).Length==5,"sidecar content read fresh");
            File.AppendAllText(original,"123");
            var revised=LocalLibrary.Scan(true);
            Check(revised.reused==1&&revised.items.Single(x=>x.id==before.id).size==14,"modified metadata invalidated");
            File.Move(original,Path.Combine(Home,"outside.wav"));
            var smaller=LocalLibrary.Scan(true);
            Check(!smaller.unchanged&&smaller.items.Count==1&&LocalLibrary.ReadAudio(before.id,out name)==null,"removed track cannot resolve to another file");
            File.WriteAllBytes(Path.Combine(root,"Protected.m4p"),new byte[24]);
            var prot=LocalLibrary.Scan().items.Single(x=>x.name=="Protected.m4p");
            Check(prot.protectedFile&&LocalLibrary.ReadAudio(prot.id,out name)==null,"protected entries remain blocked");
        }
    }
}