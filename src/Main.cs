using System;
using System.IO;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly:AssemblyTitle("Helios")]
[assembly:AssemblyProduct("Helios · 音乐播放器")]
[assembly:AssemblyVersion("1.0.4.0")]
[assembly:AssemblyFileVersion("1.0.4.0")]
[assembly:AssemblyDescription("Local music player with album artwork, synchronized lyrics and visualizations")]
namespace Helios {
    static class Program {
        [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string cls,string title);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd,int cmd);
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
        [DllImport("shell32.dll",CharSet=CharSet.Unicode)] static extern int SetCurrentProcessExplicitAppUserModelID(string appId);
#if !QA
        static Mutex singleInstance;
#endif
        public static byte[] Read(string name) {
            using (Stream s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            using (var mem=new MemoryStream()){s.CopyTo(mem);return mem.ToArray();}
        }
        internal static Icon LoadApplicationIcon(int width,int height){
            try {
                using(Stream s=Assembly.GetExecutingAssembly().GetManifestResourceStream("Helios.app.ico")){
                    if(s==null)return null;
                    return new Icon(s,width,height);
                }
            } catch { return null; }
        }
        public static string Home;
        static bool CanWriteHome(string dir){
            try{
                Directory.CreateDirectory(dir);
                string probe=Path.Combine(dir,".helios-write-probe");
                File.WriteAllText(probe,"ok");File.Delete(probe);return true;
            }catch{return false;}
        }
        static string ChooseHome(){
            string local=Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string roaming=Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string baseDir=AppDomain.CurrentDomain.BaseDirectory;
            var candidates=new System.Collections.Generic.List<string>();
            if(local.Length>0){
                candidates.Add(Path.Combine(local,"Helios","Profile"));
                candidates.Add(Path.Combine(local,"Helios"));
            }
            if(roaming.Length>0)candidates.Add(Path.Combine(roaming,"Helios","Profile"));
            candidates.Add(Path.Combine(Path.GetTempPath(),"Helios","Profile"));
            // Portable fallback for locked-down machines where user profile writes are denied.
            candidates.Add(Path.Combine(baseDir,"Helios-profile"));
            foreach(string dir in candidates)if(CanWriteHome(dir))return dir;
            return candidates[0];
        }
        [STAThread] static void Main(){
            // Keep the running button under one stable taskbar identity. The
            // executable carries the same multi-size icon as the window itself.
            try{SetCurrentProcessExplicitAppUserModelID("Raden-Mei.Helios.MusicPlayer");}catch{}
#if !QA
            // One owner for queues, playlist storage and window state. A second
            // launch wakes the existing desktop window instead of creating a
            // competing player that could overwrite the same local data.
            bool createdNew=false;
            singleInstance=new Mutex(true,"Local\\Helios-Sound-Workbench-Single",out createdNew);
            if(!createdNew){
                try {
                    IntPtr hwnd=FindWindow(null,"Helios 1.0.4  ·  音乐播放器");
                    if(hwnd!=IntPtr.Zero){ ShowWindow(hwnd,9); SetForegroundWindow(hwnd); }
                } catch {}
                return;
            }
#endif
            AppDomain.CurrentDomain.AssemblyResolve+=(o,e)=>{
                string name=new AssemblyName(e.Name).Name;
                if(name=="Microsoft.Web.WebView2.Core"||name=="Microsoft.Web.WebView2.WinForms")
                    return Assembly.Load(Read(name+".dll"));
                return null;
            };
            try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch{}
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try{
#if QA
                Home=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"testprofile");
#else
                if(Array.IndexOf(Environment.GetCommandLineArgs(),"--portable")>=0){
                    Home=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Helios-profile");
                    if(!CanWriteHome(Home))throw new IOException("请把独立版放在可写入的目录中。");
                }else Home=ChooseHome();
#endif
                Directory.CreateDirectory(Home);
                string loader=Path.Combine(Home,"WebView2Loader.dll");
                var lib=Read("loader");
                if(!File.Exists(loader)||!System.Linq.Enumerable.SequenceEqual(lib,File.ReadAllBytes(loader)))
                    File.WriteAllBytes(loader,lib);
                Application.Run(new Studio());
            }catch(Exception ex){Failed(ex);}
        }
        public static void Failed(Exception e){
            string detail=DateTime.Now.ToString("s")+" "+e+"\r\n";
            try{File.AppendAllText(Path.Combine(Path.GetTempPath(),"Helios-error.log"),detail);}catch{}
            try{File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Helios-error.log"),detail);}catch{}
#if QA
            File.AppendAllText("qa.log",e.ToString()+"\r\n");
#else
            MessageBox.Show("启动失败，请检查 Microsoft Edge WebView2 运行时。\r\n"+e.Message,"Helios",MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
        }
    }
    class Studio:Form {
        WebView2 view;
        CoreWebView2 core;
        Monitor monitor;
        JavaScriptSerializer json=new JavaScriptSerializer();
        int pending;
        bool exiting, finishing, awaitingOutro;
        Icon largeWindowIcon, smallWindowIcon;
        readonly System.Windows.Forms.Timer closeGuard=new System.Windows.Forms.Timer{Interval=850};
        Rectangle restore;
        bool maximized;
        [DllImport("user32.dll")] static extern bool ReleaseCapture();
        [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int m,IntPtr w,IntPtr l);
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h,int a,ref int v,int n);
        string WindowFile {get{return Path.Combine(Program.Home,"window-v1.txt");}}
        void RestoreGeometry(){
            try{
                var v=Array.ConvertAll(File.ReadAllText(WindowFile).Split(','),Int32.Parse);
                var r=new Rectangle(v[0],v[1],v[2],v[3]);
                var area=Screen.FromRectangle(r).WorkingArea;
                r.Width=Math.Min(area.Width,Math.Max(MinimumSize.Width,r.Width));
                r.Height=Math.Min(area.Height,Math.Max(MinimumSize.Height,r.Height));
                r.X=Math.Min(area.Right-r.Width,Math.Max(area.X,r.X));
                r.Y=Math.Min(area.Bottom-r.Height,Math.Max(area.Y,r.Y));
                maximized=v[4]==1;restore=r;Bounds=maximized?area:r;
            }catch{}
        }
        void SaveGeometry(){
            try{
                var r=maximized?restore:WindowState==FormWindowState.Minimized?RestoreBounds:Bounds;
                File.WriteAllText(WindowFile,String.Join(",",r.X,r.Y,r.Width,r.Height,maximized?1:0));
            }catch{}
        }
        public Studio(){
            Text="Helios 1.0.4  ·  音乐播放器";
            // Use the embedded multi-resolution ICO rather than extracting a
            // single shell thumbnail. Windows can then select a native frame.
            largeWindowIcon=Program.LoadApplicationIcon(256,256);
            if(largeWindowIcon!=null)Icon=largeWindowIcon;
            else try{Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);}catch{}
            ShowIcon=true;
            ShowInTaskbar=true;
            BackColor=Color.FromArgb(218,222,226);
            AutoScaleMode=AutoScaleMode.None;
            FormBorderStyle=FormBorderStyle.None;
            var area=Screen.FromPoint(Cursor.Position).WorkingArea;
            float scale;
            using(var g=Graphics.FromHwnd(IntPtr.Zero))scale=g.DpiX/96;
            MinimumSize=new Size(Math.Min(area.Width,(int)(928*scale)),Math.Min(area.Height,(int)(600*scale)));
            Size=new Size(Math.Min(area.Width,(int)(1620*scale)),Math.Min(area.Height,(int)(980*scale)));
            StartPosition=FormStartPosition.Manual;
            Location=new Point(area.X+(area.Width-Width)/2,area.Y+(area.Height-Height)/2);
            if(Bounds==area){maximized=true;restore=Rectangle.Inflate(area,-area.Width/20,-area.Height/20);}
#if QA
            MinimumSize=new Size(820,510);
            Size=new Size(1500,924);
            ShowInTaskbar=false;
            Location=new Point(-3400,0);
#else
            RestoreGeometry();
#endif
            view=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor};
            Controls.Add(view);
            Shown+=LoadUI;
            closeGuard.Tick+=(o,e)=>FinishClose();
            FormClosing+=(o,e)=>{
#if !QA
                SaveGeometry();
#endif
                if(!finishing && core!=null && monitor!=null && e.CloseReason==CloseReason.UserClosing ){
                    e.Cancel=true;
                    if(awaitingOutro)return;
                    awaitingOutro=true;
                    closeGuard.Start();
                    try{core.PostWebMessageAsJson("{\"type\":\"closing\"}");}
                    catch(Exception){FinishClose();}
                    return;
                }
                exiting=true;closeGuard.Dispose();if(monitor!=null)monitor.Dispose();
            };
            int radius=2;try{DwmSetWindowAttribute(Handle,33,ref radius,4);}catch{}
        }
        protected override void OnHandleCreated(EventArgs e){
            base.OnHandleCreated(e);
            try{
                if(largeWindowIcon!=null)SendMessage(Handle,0x80,(IntPtr)1,largeWindowIcon.Handle);
                int small=SystemInformation.SmallIconSize.Width;
                Icon nativeSmall=Program.LoadApplicationIcon(small,small);
                if(nativeSmall!=null){
                    Icon previous=smallWindowIcon;
                    smallWindowIcon=nativeSmall;
                    SendMessage(Handle,0x80,IntPtr.Zero,smallWindowIcon.Handle);
                    if(previous!=null)previous.Dispose();
                }
            }catch{
                if(smallWindowIcon==null&&Icon!=null){
                    try{SendMessage(Handle,0x80,IntPtr.Zero,Icon.Handle);}catch{}
                }
            }
        }
        protected override void Dispose(bool disposing){
            base.Dispose(disposing);
            if(disposing){
                if(smallWindowIcon!=null){smallWindowIcon.Dispose();smallWindowIcon=null;}
                if(largeWindowIcon!=null){largeWindowIcon.Dispose();largeWindowIcon=null;}
            }
        }
        void FinishClose(){
            if(finishing||exiting)return;
            finishing=true;closeGuard.Stop();
            BeginInvoke((Action)Close);
        }
        void ToggleMax(){
            if(!maximized){restore=Bounds; Bounds=Screen.FromControl(this).WorkingArea;}
            else Bounds=restore;
            maximized=!maximized;
            core.PostWebMessageAsJson(json.Serialize(new{type="max",maximized=maximized}));
        }
        async void LoadUI(object sender,EventArgs args){
            try{
                CoreWebView2Environment.SetLoaderDllFolderPath(Program.Home);
                // Local media is started by the file picker or a drop, which does not always set web activation.
                var opt=new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Home,"View"),opt);
                await view.EnsureCoreWebView2Async(env);
                core=view.CoreWebView2;
#if QA
                core.IsMuted=true;
                using(var g=Graphics.FromHwnd(IntPtr.Zero))view.ZoomFactor=96.0/g.DpiX;
                File.AppendAllText("qa.log","scale "+view.ZoomFactor+" screen "+Screen.PrimaryScreen.WorkingArea+"\r\n");
#endif
                var s=core.Settings;
                s.AreDefaultContextMenusEnabled=false;s.AreDevToolsEnabled=false;
                s.AreBrowserAcceleratorKeysEnabled=false;s.IsStatusBarEnabled=false;
                s.IsZoomControlEnabled=false;s.IsPinchZoomEnabled=false;
                // Keep our own trust decision local. WebView2 runtime may still
                // perform Microsoft's required component/diagnostics traffic;
                // PRIVACY.md must not promise that the runtime is offline.
                try{s.IsReputationCheckingRequired=false;}catch{}
                core.Profile.PreferredColorScheme=CoreWebView2PreferredColorScheme.Dark;
                core.NewWindowRequested+=(o,e)=>e.Handled=true;
                const string url="https://helios.invalid/";
                core.NavigationStarting+=(o,e)=>{if(e.Uri!=url)e.Cancel=true;};
                core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
                core.WebResourceRequested+=(o,e)=>{
                    if(e.Request.Uri==url)
                        e.Response=env.CreateWebResourceResponse(new MemoryStream(Program.Read("ui")),200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                    else if(e.Request.Uri.StartsWith("https://helios.invalid/library/"))ServeLocal(e);
                    else if(!e.Request.Uri.StartsWith("blob:")&&!e.Request.Uri.StartsWith("data:"))
                        e.Response=env.CreateWebResourceResponse(null,404,"Not found","");};
                core.WebMessageReceived+=Message;
                core.Navigate(url);
            }catch(Exception ex){Program.Failed(ex);Close();}
        }
        void Dispatch(string str,bool pcm){
            if(exiting || (pcm && pending>=8))return;
            Interlocked.Increment(ref pending);
            try{BeginInvoke((Action)(()=>{
                Interlocked.Decrement(ref pending);
                if(exiting)return;
                if(pcm)core.PostWebMessageAsString(str);else core.PostWebMessageAsJson(str);
            }));} catch(InvalidOperationException){Interlocked.Decrement(ref pending);}
        }
        static readonly System.Threading.SemaphoreSlim artworkSlots=new System.Threading.SemaphoreSlim(3);
        async void ServeLocal(CoreWebView2WebResourceRequestedEventArgs e){
            var release=e.GetDeferral();
            try{
                var parts=new Uri(e.Request.Uri).AbsolutePath.Split('/');
                string id=parts.Length==4?parts[3]:"",kind=parts.Length==4?parts[2]:"";
                bool cover=kind=="cover";string mime="application/octet-stream";
                if(cover)await artworkSlots.WaitAsync();
                Stream stream=null;
                try{
                    stream=await Task.Run<Stream>(()=>{
                        if(kind=="audio")return LocalLibrary.AudioStream(id,out mime);
                        string name;
                        byte[] b=cover?LocalLibrary.ReadCover(id,out mime):kind=="lyrics"?LocalLibrary.ReadLyrics(id,out name):null;
                        return b==null?null:new MemoryStream(b,false);
                    });
                }finally{if(cover)artworkSlots.Release();}
                if(exiting||IsDisposed){if(stream!=null)stream.Dispose();return;}
                var env=core.Environment;
                string cache=cover?"private, max-age=120":"no-store";
                e.Response=stream==null?env.CreateWebResourceResponse(null,404,"Not found",""):
                    env.CreateWebResourceResponse(stream,200,"OK","Content-Type: "+mime+"\r\nCache-Control: "+cache+"\r\nContent-Length: "+stream.Length);
            }catch{try{e.Response=core.Environment.CreateWebResourceResponse(null,404,"Not found","");}catch{}}
            finally{try{release.Complete();}catch{}}
        }
        async void LinkFiles(CoreWebView2WebMessageReceivedEventArgs e,string ticket,bool resume){
            try{
                var files=resume?null:new List<string>();
                if(!resume)foreach(object entry in e.AdditionalObjects){
                    var f=entry as CoreWebView2File;
                    files.Add(f==null?"":f.Path);
                }
                var result=await Task.Run(()=>new JavaScriptSerializer{MaxJsonLength=32000000}.Serialize(LocalLibrary.OpenFiles(files,ticket)));
                Dispatch(result,false);
            }catch{Dispatch(json.Serialize(new{type="opened",ticket=ticket,items=new object[0]}),false);}
        }
        bool scanning;
        async void ScanLibrary(bool allowReuse=false){
            if(scanning)return;
            scanning=true;
            try{
                // Enumeration, tag reads and serialization must not block WebView2 or WASAPI dispatch.
                var payload=await System.Threading.Tasks.Task.Run(()=>{
                    var writer=new JavaScriptSerializer{MaxJsonLength=32*1024*1024};
                    return writer.Serialize(LocalLibrary.Scan(allowReuse));
                });
                if(!IsDisposed&&!exiting)Dispatch(payload,false);
            }catch(Exception ex){
                if(!IsDisposed&&!exiting)Dispatch(json.Serialize(new{type="library",error=ex.Message}),false);
            }finally{scanning=false;}
        }
        void Message(object sender,CoreWebView2WebMessageReceivedEventArgs e){
            string m=e.TryGetWebMessageAsString();
            if(m=="init"&&monitor==null){
                monitor=new Monitor();
                monitor.Status=x=>Dispatch(json.Serialize(x),false);
                monitor.Audio=x=>Dispatch(x,true);
                monitor.Start();
                Dispatch(json.Serialize(new{type="max",maximized=maximized}),false);
            }else if(m.StartsWith("files:open:"))LinkFiles(e,m.Substring(11),false);
            else if(m.StartsWith("files:resume:"))LinkFiles(e,m.Substring(13),true);
            else if(m.StartsWith("files:keep:"))LocalLibrary.RememberQueue(m.Substring(11));
            else if(m=="files:forget")LocalLibrary.ForgetOpened();
            else if(m=="library:scan"||m=="library:refresh"){
                ScanLibrary(m=="library:refresh");
            }else if(m=="library:addFolder"){
                using(var dlg=new FolderBrowserDialog()){
                    dlg.Description="选择已下载音乐所在的文件夹";dlg.ShowNewFolderButton=false;
                    if(dlg.ShowDialog()==DialogResult.OK)LocalLibrary.AddCustomRoot(dlg.SelectedPath);
                }
                ScanLibrary();
            }else if(m.StartsWith("source:")&&monitor!=null)monitor.Select(m.Substring(7));
            else if(m=="close")BeginInvoke((Action)Close);
            else if(m=="closed" && awaitingOutro){
#if QA
                File.AppendAllText("qa.log","log:PASS animated close acknowledged\r\n");
#endif
                FinishClose();
            }
            else if(m=="min")WindowState=FormWindowState.Minimized;
            else if(m=="max")ToggleMax();
            else if(m=="drag"&&!maximized){
                ReleaseCapture(); SendMessage(Handle,0xA1,new IntPtr(2),IntPtr.Zero);
            }else if(m.StartsWith("resize:")&&!maximized){
                int n;if(int.TryParse(m.Substring(7),out n)&&n>=1&&n<=8){
                    ReleaseCapture();SendMessage(Handle,0x112,new IntPtr(0xF000+n),IntPtr.Zero);
                }
            }
#if QA
            else if(m=="qa:pick")PickTestFile();
            else if(m.StartsWith("log:"))File.AppendAllText("qa.log",m+"\r\n");
            else if(m.StartsWith("shot:"))Screenshot(m.Substring(5));
            else if(m.StartsWith("cap:"))CaptureFrame(m.Substring(4));
            else if(m.StartsWith("dpr:")){
                using(var g=Graphics.FromHwnd(IntPtr.Zero))view.ZoomFactor=96.0/g.DpiX*int.Parse(m.Substring(4));
            }
            else if(m.StartsWith("size:")){
                var dims=m.Substring(5).Split('x');
                Size=new Size(int.Parse(dims[0]),int.Parse(dims[1]));
            }
#endif
        }
#if QA
        // QA only. Fixed fixture in this isolated test directory, no path from web content.
        async void PickTestFile(){
            try{
                string path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"direct.wav");
                if(!File.Exists(path))return;
                var doc=json.DeserializeObject(await core.CallDevToolsProtocolMethodAsync("DOM.getDocument","{}")) as Dictionary<string,object>;
                var root=doc["root"] as Dictionary<string,object>;
                var node=json.DeserializeObject(await core.CallDevToolsProtocolMethodAsync("DOM.querySelector",json.Serialize(new{nodeId=root["nodeId"],selector="#pick"}))) as Dictionary<string,object>;
                await core.CallDevToolsProtocolMethodAsync("DOM.setFileInputFiles",json.Serialize(new { nodeId=node["nodeId"],files=new string[]{path} }));
            }catch(Exception ex){File.AppendAllText("qa.log","log:ERROR native-pick "+ex.Message+"\\r\\n");}
        }
        async void CaptureFrame(string name){
            try{
                using(var f=File.Create(name+".png"))
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
                try{core.PostWebMessageAsJson(json.Serialize(new{type="frameDone",name=name}));}catch{}
            }catch(Exception e){
                File.AppendAllText("qa.log","cap-error "+name+" "+e.Message+"\r\n");
                try{core.PostWebMessageAsJson(json.Serialize(new{type="frameDone",name=name,error=e.Message}));}catch{}
            }
        }
        async void Screenshot(string name){
            try{
                using(var f=File.Create(name+".png"))
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
                File.AppendAllText("qa.log","shot "+name+"\r\n");
            }catch(Exception e){Program.Failed(e);}
        }
#endif
    }
}
