using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace Helios {
    public class LibraryRoot {
        public string id, label, path;
        public int count;
        public bool custom;
    }
    public class LibraryItem {
        public string id, name, ext, format, title, artist, album, genre, folder, rootId, rootLabel, sidecarName, note, lyricSource;
        public long size, modified, durationMs;
        public string artVersion;
        public int track, disc, year, sampleRate, bits, channels;
        public bool sidecar, protectedFile, hasCover;
    }
    public class LibraryResult {
        public string type = "library";
        public List<LibraryItem> items = new List<LibraryItem>();
        public List<LibraryRoot> roots = new List<LibraryRoot>();
        public int total, limited, reused, skipped;
        public long elapsedMs;
        public bool truncated, unchanged;
        public string scannedAt, error;
    }

    /// Offline library: scans already-downloaded local files and their sidecar lyrics.
    /// Apple Music subscription downloads (.m4p, sample entry "drms") are recognised and
    /// their metadata is read, but they stay protected and are never handed to the decoder.
    public static class LocalLibrary {
        const int MaxItems = 10000;
        const int MaxFilesPerRoot = 40000;
        const int MaxDepth = 7;
        static readonly object gate = new object();
        static Dictionary<string, Entry> map = new Dictionary<string, Entry>(StringComparer.Ordinal);
        static readonly HashSet<string> AudioExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
            ".mp3", ".flac", ".wav", ".m4a", ".m4b", ".m4p", ".aac", ".ogg", ".opus", ".webm", ".aif", ".aiff"
        };
        static readonly string[] SubExt = { ".lrc", ".srt", ".vtt"
        };
        class Entry {
            public LibraryItem item;
            public string path, sidecarPath;
            public long ticks;
            public string artPath; public long artTicks; public bool embedded;
        }
        class DirNode {
            public string path; public int depth;
            public DirNode(string p, int d) { path = p; depth = d; }
        }
        static string ConfigPath {
            get { return Path.Combine(Program.Home, "library-folders.txt"); }
        }
        static string Full(string path) {
            try { return Path.GetFullPath(path).TrimEnd('\\', '/'); } catch { return path; }
        }
        static string RootLabel(string path, string fallback) {
            string name = "";
            try { name = new DirectoryInfo(path).Name; } catch { }
            return string.IsNullOrEmpty(name) ? fallback : name;
        }
        static void AddCandidate(List<LibraryRoot> list, string path, string label, bool custom, HashSet<string> seen) {
            if (string.IsNullOrEmpty(path)) return;
            string full;
            try { full = Full(path); if (!Directory.Exists(full)) return; } catch { return; }
            if (!seen.Add(full)) return;
            list.Add(new LibraryRoot { id = "r" + (list.Count + 1), label = label, path = full, custom = custom });
        }
        static List<string> ReadCustomRoots() {
            var outList = new List<string>();
            try {
                if (File.Exists(ConfigPath))
                    foreach (string line in File.ReadAllLines(ConfigPath, Encoding.UTF8)) {
                        string s = line.Trim();
                        if (s.Length > 0) outList.Add(s);
                    }
            } catch { }
            return outList;
        }
        public static string AddCustomRoot(string path) {
            try {
                string full = Full(path);
                if (!Directory.Exists(full)) return null;
                var list = ReadCustomRoots();
                bool has = false;
                foreach (string p in list) if (string.Equals(Full(p), full, StringComparison.OrdinalIgnoreCase)) { has = true; break; }
                if (!has) list.Add(full);
                Directory.CreateDirectory(Program.Home);
                File.WriteAllLines(ConfigPath, list.ToArray(), new UTF8Encoding(false));
                return full;
            } catch { return null; }
        }
        static List<LibraryRoot> Roots() {
            var list = new List<LibraryRoot>();
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            string env = Environment.GetEnvironmentVariable("HELIOS_LIBRARY_ROOTS") ?? "";
            foreach (string p in env.Split(new[] { ';' }, StringSplitOptions.RemoveEmptyEntries)) {
                string full = Full(p.Trim());
                AddCandidate(list, full, RootLabel(full, "指定目录"), true, seen);
            }
            foreach (string p in ReadCustomRoots()) {
                string full = Full(p);
                AddCandidate(list, full, RootLabel(full, "自选文件夹"), true, seen);
            }
            if (Environment.GetEnvironmentVariable("HELIOS_LIBRARY_ONLY") == "1") return list;
            string profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            string music = Environment.GetFolderPath(Environment.SpecialFolder.MyMusic);
            AddCandidate(list, music, "音乐 · 含 Apple Music 下载", false, seen);
            AddCandidate(list, Path.Combine(profile, "Downloads"), "下载", false, seen);
            AddCandidate(list, Path.Combine(profile, "Desktop"), "桌面", false, seen);
            AddCandidate(list, Path.Combine(profile, "OneDrive", "Music"), "OneDrive 音乐", false, seen);
            // Domestic player default download locations (m3u/plain FLAC/MP3 and VIP NCM).
            AddCandidate(list, Path.Combine(music, "CloudMusic"), "网易云音乐下载", false, seen);
            AddCandidate(list, Path.Combine(music, "网易云音乐"), "网易云音乐下载", false, seen);
            AddCandidate(list, Path.Combine(music, "QQMusic"), "QQ 音乐下载", false, seen);
            AddCandidate(list, Path.Combine(profile, "Documents", "CloudMusic"), "网易云音乐文档下载", false, seen);
            AddCandidate(list, Path.Combine(profile, "Documents", "网易云音乐"), "网易云音乐文档下载", false, seen);
            AddCandidate(list, @"D:\CloudMusic", "网易云音乐 D 盘下载", false, seen);
            AddCandidate(list, @"D:\Netease\CloudMusic", "网易云音乐 D 盘下载", false, seen);
            AddCandidate(list, @"D:\网易云音乐", "网易云音乐 D 盘下载", false, seen);
            AddCandidate(list, @"D:\QQ音乐", "QQ 音乐 D 盘下载", false, seen);
            return list;
        }
        static int Num(string s){if(String.IsNullOrEmpty(s))return 0;var m=System.Text.RegularExpressions.Regex.Match(s,@"\d+");int v;return m.Success&&int.TryParse(m.Value,out v)?v:0;}
        static string ImageMime(byte[] b,string fallback){
            if(b!=null&&b.Length>3){if(b[0]==0x89&&b[1]==0x50&&b[2]==0x4E&&b[3]==0x47)return "image/png";if(b[0]==0xFF&&b[1]==0xD8)return "image/jpeg";if(b[0]==0x47&&b[1]==0x49&&b[2]==0x46)return "image/gif";if(b[0]==0x52&&b[1]==0x49&&b[2]==0x46&&b[3]==0x46)return "image/webp";}
            return String.IsNullOrEmpty(fallback)?"image/jpeg":fallback;
        }
        static string ReadTags(string path,string ext,LibraryItem item,out byte[] cover,out string coverMime){
            cover=null;coverMime=null;
            try{
                // Full local containers (FLAC/MP3/M4A/OGG/WAV) are handled by the
                // read-only TagReader. It returns bounded cover art in memory and
                // never uses tag strings as paths or executable content.
                TagData tag=TagReader.Read(path);
                if(tag==null)return "";
                if(!String.IsNullOrEmpty(tag.title))item.title=tag.title.Trim();
                item.artist=(tag.artist??"").Trim();item.album=(tag.album??"").Trim();item.genre=(tag.genre??"").Trim();
                item.track=Num(tag.track);item.disc=Num(tag.disc);item.year=Num(tag.year);
                item.sampleRate=Math.Max(0,tag.sampleRate);item.bits=Math.Max(0,tag.bits);item.channels=Math.Max(0,tag.channels);
                if(tag.durationMs>0)item.durationMs=tag.durationMs;
                if(tag.coverBytes!=null&&tag.coverBytes.Length>0){cover=tag.coverBytes;coverMime=ImageMime(cover,tag.coverMime);}
                return "";
            }catch{}
            cover=null;coverMime=null;
            return "";
        }
        static uint U32le(byte[] b,int p){return (uint)(b[p]|b[p+1]<<8|b[p+2]<<16|b[p+3]<<24);}
        static uint U32(byte[] b, int p) { return ((uint)b[p] << 24) | ((uint)b[p + 1] << 16) | ((uint)b[p + 2] << 8) | b[p + 3]; }
        static ulong U64(byte[] b, int p) { return ((ulong)U32(b, p) << 32) | U32(b, p + 4); }
        static int BoxHeader(byte[] b, int p, int end, out int size, out string type, out int header) {
            size = 0; type = ""; header = 8;
            if (p + 8 > end) return 0;
            uint s32 = U32(b, p);
            type = Encoding.GetEncoding(28591).GetString(b, p + 4, 4);
            if (s32 == 1) {
                if (p + 16 > end) return 0;
                ulong s64 = U64(b, p + 8);
                if (s64 > (ulong)Int32.MaxValue) return 0;
                size = (int)s64; header = 16;
            } else if (s32 == 0) { size = end - p; }
            else { if (s32 > (uint)Int32.MaxValue) return 0; size = (int)s32; }
            if (size < header || p + size > end) return 0;
            return 1;
        }
        static bool FindChild(byte[] b, int start, int end, string want, out int payload, out int payloadLen) {
            payload = 0; payloadLen = 0;
            int p = start;
            while (p + 8 <= end) {
                int size, header; string type;
                if (BoxHeader(b, p, end, out size, out type, out header) == 0) break;
                if (type == want) { payload = p + header; payloadLen = size - header; return true; }
                p += size;
            }
            return false;
        }
        static string CleanMeta(string s) {
            if (s == null) return "";
            return s.Trim('\0', ' ', '\r', '\n', '\t');
        }
        static string DataText(byte[] b, int start, int len, uint dataType) {
            if (len <= 0 || start + len > b.Length) return "";
            if (dataType == 2) return CleanMeta(Encoding.BigEndianUnicode.GetString(b, start, len));
            try {
                string s = new UTF8Encoding(false, true).GetString(b, start, len);
                return CleanMeta(s);
            } catch {
                return CleanMeta(Encoding.GetEncoding("gb18030").GetString(b, start, len));
            }
        }
        static void ReadAppleMetadata(string path, LibraryItem item) {
            byte[] b = File.ReadAllBytes(path);
            int moov, moovLen;
            if (!FindChild(b, 0, b.Length, "moov", out moov, out moovLen)) return;
            int mv, mvl;
            if (FindChild(b, moov, moov + moovLen, "mvhd", out mv, out mvl) && mvl >= 20) {
                byte version = b[mv];
                ulong timescale = 0, duration = 0;
                if (version == 0 && mvl >= 20) { timescale = U32(b, mv + 12); duration = U32(b, mv + 16); }
                else if (version == 1 && mvl >= 32) { timescale = U32(b, mv + 20); duration = U64(b, mv + 24); }
                if (timescale > 0) item.durationMs = (long)((double)duration * 1000.0 / timescale);
            }
            int udta, udtaLen;
            if (!FindChild(b, moov, moov + moovLen, "udta", out udta, out udtaLen)) return;
            int meta, metaLen;
            if (!FindChild(b, udta, udta + udtaLen, "meta", out meta, out metaLen)) return;
            int ilst, ilstLen;
            if (!FindChild(b, meta + 4, meta + metaLen, "ilst", out ilst, out ilstLen)) return;
            string title = "", artist = "", album = "";
            int p = ilst, end = ilst + ilstLen;
            while (p + 8 <= end) {
                int size, header; string key;
                if (BoxHeader(b, p, end, out size, out key, out header) == 0) break;
                int q = p + header, qEnd = p + size;
                while (q + 8 <= qEnd) {
                    int ds, dh; string dt;
                    if (BoxHeader(b, q, qEnd, out ds, out dt, out dh) == 0) break;
                    if (dt == "data" && ds >= dh + 8) {
                        int payload = q + dh;
                        uint dataType = U32(b, payload);
                        string value = DataText(b, payload + 8, ds - dh - 8, dataType);
                        if (key == "sonm" || key == "\u00a9nam") title = value;
                        else if (key == "soar" || key == "\u00a9ART" || key == "aART") artist = value;
                        else if (key == "soal" || key == "\u00a9alb") album = value;
                    }
                    q += ds;
                }
                p += size;
            }
            if (!string.IsNullOrEmpty(title)) item.title = title;
            item.artist = artist;
            item.album = album;
        }
        static bool HasAppleProtection(string path, string ext) {
            if (String.Equals(ext, ".m4p", StringComparison.OrdinalIgnoreCase)) return true;
            if (!String.Equals(ext, ".m4a", StringComparison.OrdinalIgnoreCase) && !String.Equals(ext, ".m4b", StringComparison.OrdinalIgnoreCase)) return false;
            try {
                using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
                    int n = (int)Math.Min(fs.Length, 1024 * 1024);
                    byte[] head = new byte[n]; fs.Read(head, 0, n);
                    string latin = Encoding.GetEncoding(28591).GetString(head);
                    return latin.IndexOf("drms", StringComparison.Ordinal) >= 0 && latin.IndexOf("sinf", StringComparison.Ordinal) >= 0;
                }
            } catch { return false; }
        }
        static string Mime(string ext) {
            switch (ext.ToLowerInvariant()) {
                case ".mp3": return "audio/mpeg";
                case ".flac": return "audio/flac";
                case ".wav": return "audio/wav";
                case ".m4a": case ".m4b": case ".m4p": return "audio/mp4";
                case ".aac": return "audio/aac";
                case ".ogg": case ".opus": return "audio/ogg";
                case ".webm": return "audio/webm";
                case ".aif": case ".aiff": return "audio/aiff";
                default: return "application/octet-stream";
            }
        }
        static string RelFolder(string dir, string root) {
            try {
                if (dir.Length <= root.Length) return "";
                string r = dir.Substring(root.Length).TrimStart('\\', '/');
                return r.Replace('\\', '/');
            } catch { return ""; }
        }
        // Per-path ID independent of enumeration order. Old fN references are
        // resolved conservatively by the playlist migration in the client.
        static string PathKey(System.Security.Cryptography.SHA256 sha, string path) {
            byte[] bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(path.ToUpperInvariant()));
            return "t" + BitConverter.ToString(bytes, 0, 16).Replace("-", "");
        }
        static readonly long Epoch = new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc).Ticks;
        public static LibraryResult Scan(bool allowReuse=false) {
            var watch=System.Diagnostics.Stopwatch.StartNew();
            var result=new LibraryResult{scannedAt=DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")};
            var previous=new Dictionary<string,Entry>(StringComparer.OrdinalIgnoreCase);
            lock(gate)foreach(var e in map.Values)previous[e.path]=e;
            var next=new Dictionary<string,Entry>(StringComparer.Ordinal);
            var visited=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var dirs=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            try {
              using(var sha=System.Security.Cryptography.SHA256.Create()){
                foreach(var root in Roots()){
                    var queue=new Queue<DirNode>();
                    queue.Enqueue(new DirNode(root.path,0));
                    int seen=0;
                    while(queue.Count>0){
                        if(seen>=MaxFilesPerRoot||next.Count>=MaxItems){result.truncated=true;break;}
                        var node=queue.Dequeue();
                        if(!dirs.Add(node.path))continue;
                        var dir=new DirectoryInfo(node.path);
                        var candidates=new List<FileInfo>();
                        var images=new Dictionary<string,FileInfo>(StringComparer.OrdinalIgnoreCase);
                        var lyrics=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
                        // One listing supplies size, write time and all sidecars. No per-track File.Exists probes.
                        try{
                            foreach(var f in dir.EnumerateFiles()){
                                if(++seen>MaxFilesPerRoot){result.truncated=true;break;}
                                if((f.Attributes&FileAttributes.ReparsePoint)!=0)continue;
                                if(AudioExt.Contains(f.Extension))candidates.Add(f);
                                else if(Array.IndexOf(artExt,f.Extension.ToLowerInvariant())>=0)images[f.Name]=f;
                                else if(Array.IndexOf(SubExt,f.Extension.ToLowerInvariant())>=0)lyrics[f.Name]=f.Name;
                            }
                        }catch{result.skipped++;}
                        foreach(var fi in candidates){
                            if(next.Count>=MaxItems){result.truncated=true;break;}
                            try{
                                var full=fi.FullName;
                                if(!visited.Add(full))continue;
                                string title=Path.GetFileNameWithoutExtension(fi.Name),sub="",subSource="",subAbs=null;
                                foreach(string suffix in SubExt){
                                    string hit;
                                    if(lyrics.TryGetValue(title+suffix,out hit)){
                                        subAbs=Path.Combine(node.path,hit);
                                        sub=hit;
                                        break;
                                    }
                                }
                                Entry prev,entry;
                                long ticks=fi.LastWriteTimeUtc.Ticks,artTicks=0;
                                string art=images.Count>0?FindArt(node.path,title,images,out artTicks):null;
                                if(previous.TryGetValue(full,out prev)&&prev.ticks==ticks&&prev.item.size==fi.Length&&
                                   prev.artPath==art&&prev.artTicks==artTicks&&prev.item.sidecarName==sub&&prev.item.lyricSource==subSource&&prev.item.rootId==root.id&&prev.item.rootLabel==root.label&&prev.path==full){
                                    entry=prev;
                                    result.reused++;
                                }else{
                                    string ext=fi.Extension.ToLowerInvariant();
                                    bool prot=HasAppleProtection(full,ext);
                                    var item=new LibraryItem{
                                        id=PathKey(sha,full),ext=ext.Substring(1),format=prot&&ext==".m4p"?"Apple Music 下载":ext.Substring(1).ToUpperInvariant(),
                                        name=fi.Name,title=title,artist="",album="",folder=RelFolder(fi.DirectoryName,root.path),
                                        rootId=root.id,rootLabel=root.label,size=fi.Length,modified=(ticks-Epoch)/TimeSpan.TicksPerMillisecond,
                                        sidecar=sub.Length>0,sidecarName=sub,lyricSource=subSource,protectedFile=prot
                                    };
                                    byte[] cover=null;string coverMime=null;
                                    if(!prot){
                                        string ncmSongId=ReadTags(full,ext,item,out cover,out coverMime)??"";
                                        item.hasCover=cover!=null&&cover.Length>0;
                                    }
                                    if(prot){
                                        if(ext==".m4p"||ext==".m4a"||ext==".m4b")try{ReadAppleMetadata(full,item);}catch{}
                                        item.note="Apple Music 订阅下载受 DRM 保护，不能由本地解码器直接读取音频或歌词";
                                    }
                                    item.hasCover=!prot&&(item.hasCover||art!=null);item.artVersion=(artTicks^ticks).ToString();
                                    entry=new Entry{item=item,path=full,ticks=ticks,sidecarPath=subAbs,embedded=cover!=null,artPath=art,artTicks=artTicks};
                                }
                                next.Add(entry.item.id,entry);
                                result.items.Add(entry.item);root.count++;
                            }catch{result.skipped++;}
                        }
                        if(node.depth<MaxDepth&&next.Count<MaxItems){
                            try{
                                foreach(var child in dir.EnumerateDirectories()){
                                    if(child.Name.StartsWith(".")||child.Name.StartsWith("$")||(child.Attributes&FileAttributes.ReparsePoint)!=0)continue;
                                    queue.Enqueue(new DirNode(child.FullName,node.depth+1));
                                }
                            }catch{result.skipped++;}
                        }else if(next.Count>=MaxItems)result.truncated=true;
                    }
                    result.roots.Add(root);
                }
              }
              var imported=new LibraryRoot{id="opened",label="已打开",path="",custom=true};
              using(var sha=System.Security.Cryptography.SHA256.Create())foreach(var path in ReadPaths("opened-files")){
                  if(next.Count>=MaxItems||!visited.Add(path))continue;
                  var linkedEntry=OpenOne(path,sha);
                  if(linkedEntry==null||next.ContainsKey(linkedEntry.item.id))continue;
                  imported.count++;next.Add(linkedEntry.item.id,linkedEntry);result.items.Add(linkedEntry.item);
              }
              if(imported.count>0)result.roots.Add(imported);
              result.unchanged=allowReuse&&previous.Count==next.Count&&result.reused==next.Count;
              if(!result.unchanged)result.items.Sort(delegate(LibraryItem a,LibraryItem b){
                  int c=b.modified.CompareTo(a.modified);
                  if(c==0)c=string.Compare(a.name,b.name,StringComparison.OrdinalIgnoreCase);
                  return c!=0?c:string.CompareOrdinal(a.id,b.id);
              });
              result.total=result.limited=result.items.Count;
              if(result.unchanged)result.items.Clear();
              lock(gate)map=next;
            }catch(Exception ex){result.error=ex.Message;}
            result.elapsedMs=watch.ElapsedMilliseconds;
            return result;
        }
        static bool IsDigits(string s){if(string.IsNullOrEmpty(s))return false;foreach(char c in s)if(c<'0'||c>'9')return false;return true;}

        // Store only file references accepted by WebView2 or the existing index.
        // A tag, playlist or script message never supplies a filesystem path.
        static readonly object pathsGate=new object();
        static readonly Dictionary<string,Entry> linked=new Dictionary<string,Entry>();
        static readonly string[] artExt={".jpg",".jpeg",".png",".webp"};
        static readonly string[] artNames={"cover","folder","front","album","artwork"};
        static string RefPath(string name){return Path.Combine(Program.Home,name+".txt");}
        static List<string> ReadPaths(string name){
            var set=new List<string>();
            lock(pathsGate)try{
                if(File.Exists(RefPath(name)))foreach(var p in File.ReadLines(RefPath(name))){
                    if(set.Count>=2000)break;
                    if(!String.IsNullOrWhiteSpace(p)&&Path.IsPathRooted(p)&&AudioExt.Contains(Path.GetExtension(p)))set.Add(p);
                }
            }catch{}
            return set;
        }
        static void WritePaths(string name,List<string> paths){
            lock(pathsGate)try{
                string dst=RefPath(name),tmp=dst+".new";
                if(paths.Count==0){if(File.Exists(dst))File.Delete(dst);return;}
                File.WriteAllLines(tmp,paths,Encoding.UTF8);
                if(File.Exists(dst))File.Replace(tmp,dst,null);else File.Move(tmp,dst);
            }catch{}
        }
        static bool Lookup(string id,out Entry e){
            e=null;
            return !String.IsNullOrEmpty(id)&&(map.TryGetValue(id,out e)||linked.TryGetValue(id,out e));
        }
        public static void RememberQueue(string keys){
            var result=new List<string>();var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var wanted=new HashSet<string>(keys.Split(','));
            lock(gate)foreach(string id in wanted){
                Entry entry;
                if(result.Count>=2000)break;
                if(Lookup(id,out entry)&&!entry.item.protectedFile&&seen.Add(entry.path))result.Add(entry.path);
            }
            // Preserve temporarily unavailable paths when the queue is re-saved.
            if(result.Count<wanted.Count&&keys.Length>0)using(var sha=System.Security.Cryptography.SHA256.Create()){
                foreach(var path in ReadPaths("queue-links"))
                    if(result.Count<2000&&wanted.Contains(PathKey(sha,path))&&seen.Add(path))result.Add(path);
            }
            WritePaths("queue-links",result);
        }
        public static void ForgetOpened(){WritePaths("opened-files",new List<string>());}
        static string FindArt(string dir,string title,Dictionary<string,FileInfo> files,out long ticks){
            ticks=0;
            for(int i=-1;i<artNames.Length;i++){
                string basename=i<0?title:artNames[i];
                foreach(string ext in artExt){
                    try{
                        FileInfo f;string file=basename+ext;
                        if(files!=null){if(!files.TryGetValue(file,out f))continue;}
                        else{f=new FileInfo(Path.Combine(dir,file));if(!f.Exists)continue;}
                        if(f.Length<16||f.Length>20*1024*1024||(f.Attributes&FileAttributes.ReparsePoint)!=0)continue;
                        ticks=f.LastWriteTimeUtc.Ticks;return f.FullName;
                    }catch{}
                }
            }
            return null;
        }
        static Entry OpenOne(string path,System.Security.Cryptography.SHA256 sha){
            try{
                var f=new FileInfo(path);
                if(!f.Exists||!AudioExt.Contains(f.Extension)||(f.Attributes&FileAttributes.ReparsePoint)!=0)return null;
                string full=f.FullName,ext=f.Extension.ToLowerInvariant();
                if(HasAppleProtection(full,ext))return null;
                string title=Path.GetFileNameWithoutExtension(f.Name);
                var item=new LibraryItem{id=PathKey(sha,full),ext=ext.Substring(1),format=ext.Substring(1).ToUpperInvariant(),name=f.Name,title=title,
                    folder=f.Directory.Name,artist="",album="",rootId="opened",rootLabel="已打开",size=f.Length,
                    modified=(f.LastWriteTimeUtc.Ticks-Epoch)/TimeSpan.TicksPerMillisecond,sidecarName="",lyricSource=""};
                var e=new Entry{path=full,item=item,ticks=f.LastWriteTimeUtc.Ticks};
                foreach(var suffix in SubExt){
                    string sub=Path.Combine(f.DirectoryName,title+suffix);
                    if(File.Exists(sub)&&(File.GetAttributes(sub)&FileAttributes.ReparsePoint)==0){item.sidecar=true;item.sidecarName=Path.GetFileName(sub);e.sidecarPath=sub;break;}
                }
                byte[] img;string mime;
                ReadTags(full,ext,item,out img,out mime);
                e.embedded=img!=null;
                if(!e.embedded)e.artPath=FindArt(f.DirectoryName,title,null,out e.artTicks);
                item.hasCover=e.embedded||e.artPath!=null;
                item.artVersion=(e.artTicks^e.ticks).ToString();
                return e;
            }catch{return null;}
        }
        public static object OpenFiles(List<string> paths,string ticket){
            bool resume=paths==null;
            if(resume)paths=ReadPaths("queue-links");
            var rows=new List<LibraryItem>();var add=new List<string>();
            using(var sha=System.Security.Cryptography.SHA256.Create()){
                foreach(var path in paths){
                    Entry e=OpenOne(path,sha);
                    rows.Add(e==null?null:e.item);
                    if(e==null)continue;
                    lock(gate)linked[e.item.id]=e;
                    if(!resume)add.Add(e.path);
                }
            }
            if(add.Count>0)lock(pathsGate){
                add.AddRange(ReadPaths("opened-files"));var unique=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var keep=new List<string>();
                foreach(var p in add)if(keep.Count<2000&&unique.Add(p))keep.Add(p);
                WritePaths("opened-files",keep);
            }
            return new{type="opened",ticket=ticket,items=rows};
        }
        public static byte[] ReadCover(string id,out string mime){
            mime="application/octet-stream";Entry e;
            lock(gate)if(!Lookup(id,out e)||e.item.protectedFile||!e.item.hasCover)return null;
            try{
                if(e.embedded){
                    var tag=TagReader.Read(e.path);
                    if(tag!=null&&tag.coverBytes!=null){mime=ImageMime(tag.coverBytes,tag.coverMime);return tag.coverBytes;}
                }else if(e.artPath!=null){
                    var fi=new FileInfo(e.artPath);
                    if(!fi.Exists||fi.Length>20*1024*1024||(fi.Attributes&FileAttributes.ReparsePoint)!=0)return null;
                    var image=File.ReadAllBytes(e.artPath);mime=ImageMime(image,"");
                    if(mime.StartsWith("image/"))return image;
                }
            }catch{}
            return null;
        }
        public static Stream AudioStream(string id,out string mime){
            mime="application/octet-stream";Entry e;
            lock(gate)if(!Lookup(id,out e)||e.item.protectedFile)return null;
            try{
                mime=Mime("."+e.item.ext);
                return new FileStream(e.path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete,65536,FileOptions.SequentialScan);
            }catch{return null;}
        }
        public static byte[] ReadAudio(string id, out string mime) {
            mime = "application/octet-stream";
            string path = null; string ext = "";
            lock (gate) {
                Entry e;
                if (id == null || !Lookup(id, out e) || e.item.protectedFile) return null;
                path = e.path; ext = "." + e.item.ext;
            }
            try {
                if (!File.Exists(path)) return null;
                mime = Mime(ext);
                return File.ReadAllBytes(path);
            } catch { return null; }
        }
        public static byte[] ReadLyrics(string id, out string name) {
            name = "";
            string path = null;
            string source = "";
            lock (gate) {
                Entry e;
                if (id == null || !Lookup(id, out e) || e.item.protectedFile) return null;
                path = e.sidecarPath; name = e.item.sidecarName;
                source = e.item.lyricSource ?? "";
            }
            try {
                if (string.IsNullOrEmpty(path) || !File.Exists(path)) return null;
                return File.ReadAllBytes(path);
            } catch { return null; }
        }
    }
}
