using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
namespace Helios {
    static class Program {
        public static string Home;
        static void Main(string[] args) {
            Home=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"indexlab");
            Environment.SetEnvironmentVariable("HELIOS_LIBRARY_ONLY","1");
            Environment.SetEnvironmentVariable("HELIOS_LIBRARY_ROOTS",Path.GetFullPath(args[0]));
            var before=GC.GetTotalMemory(true);
            var r=LocalLibrary.Scan();
            var used=GC.GetTotalMemory(true)-before;
            var watch=Stopwatch.StartNew();
            var s=LocalLibrary.Scan(true);
            var t=watch.ElapsedMilliseconds;
            int covers=0;
#if REV3
            covers=r.items.Count(i=>i.hasCover);
#endif
            Console.WriteLine("{0},{1},{2},{3},{4},{5},{6},{7}",args[1],r.items.Count,r.elapsedMs,t,s.reused,covers,used,r.skipped);
        }
    }
}