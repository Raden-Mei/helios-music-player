using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using System.Diagnostics;

namespace Helios {
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator { }
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
    interface Devices {
        Collection EnumAudioEndpoints(int flow, uint state);
        Device GetDefaultAudioEndpoint(int flow, int role);
        Device GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id);
    }
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
    interface Collection { uint GetCount(); Device Item(uint index); }
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("D666063F-1587-4E43-81F1-B948E807363F")]
    interface Device {
        [return:MarshalAs(UnmanagedType.IUnknown)] object Activate(ref Guid iid, int context, IntPtr options);
        Properties OpenPropertyStore(int mode);
        [return:MarshalAs(UnmanagedType.LPWStr)] string GetId();
        uint GetState();
    }
    [StructLayout(LayoutKind.Sequential)] struct Key { public Guid id; public uint pid; }
    [StructLayout(LayoutKind.Explicit,Size=24)] struct Variant {
        [FieldOffset(0)] public ushort type;
        [FieldOffset(8)] public IntPtr value;
    }
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99")]
    interface Properties {
        void Count(); void GetAt(); void GetValue(ref Key key,out Variant result);
    }
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2")]
    interface Client {
        void Initialize(int mode, uint flags, long duration, long period, IntPtr format, IntPtr session);
        uint GetBufferSize(); long GetStreamLatency(); uint GetCurrentPadding(); void IsFormatSupported();
        IntPtr GetMixFormat(); void GetDevicePeriod(); void Start(); void Stop(); void Reset(); void SetEventHandle();
        [return:MarshalAs(UnmanagedType.IUnknown)] object GetService(ref Guid iid);
    }
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317")]
    interface Capture {
        void GetBuffer(out IntPtr data,out uint frames,out uint flags,IntPtr devPos, IntPtr clock);
        void ReleaseBuffer(uint frames); uint GetNextPacketSize();
    }
    internal sealed class Monitor : IDisposable {
        [DllImport("ole32.dll")] static extern int PropVariantClear(ref Variant p);
        public Action<object> Status;
        public Action<string> Audio;
        volatile bool closing;
        volatile string selected = "";
        int revision;
        Thread worker;
        static void Release(object x) { if(x!=null && Marshal.IsComObject(x)) Marshal.ReleaseComObject(x); }
        static string Name(Device d) {
            Properties props=null;
            try {
                props=d.OpenPropertyStore(0);
                var k=new Key{id=new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"),pid=14};
                Variant v; props.GetValue(ref k,out v);
                try {return v.type==31?Marshal.PtrToStringUni(v.value):"Audio";} finally {PropVariantClear(ref v);}
            } catch{return "Audio";} finally {Release(props);}
        }
        void List(Devices e) {
            var items=new List<object>();
            Collection c=null;
            try {
                c=e.EnumAudioEndpoints(0,1);
                for(uint i=0;i<c.GetCount();i++) {
                    Device d=c.Item(i);
                    try{items.Add(new {id=d.GetId(),label=Name(d)});}finally{Release(d);}
                }
            }finally{Release(c);}
            Status(new {type="devices",items=items});
        }
        public void Start(){
            worker=new Thread(Loop){IsBackground=true,Name="WASAPI loopback"};
            worker.SetApartmentState(ApartmentState.MTA);
            worker.Start();
        }
        public void Select(string id){selected=id;Interlocked.Increment(ref revision);}
        public void Dispose(){closing=true; if(worker!=null)worker.Join(350);}
        bool Valid(int n){return !closing&&n==revision;}
        void Loop(){
            while(!closing){
                int rev=revision;
                if(selected=="off"){Thread.Sleep(80);continue;}
                Devices e=null;Device d=null; Client audio=null; Capture reader=null;
                try{
                    e=(Devices)new Enumerator(); List(e);
                    string id=selected;
                    if(!Valid(rev))continue;
                    d=id==""?e.GetDefaultAudioEndpoint(0,1):e.GetDevice(id);
                    string uid=d.GetId();
                    Guid g=typeof(Client).GUID;
                    audio=(Client)d.Activate(ref g,23,IntPtr.Zero);
                    IntPtr format=audio.GetMixFormat();
                    int rate,channels,bits,stride,tag,valid;
                    try {
                        tag=(ushort)Marshal.ReadInt16(format);
                        channels=Marshal.ReadInt16(format,2);
                        rate=Marshal.ReadInt32(format,4);
                        stride=Marshal.ReadInt16(format,12);
                        bits=Marshal.ReadInt16(format,14);valid=bits;
                        if(tag==65534) {valid=Marshal.ReadInt16(format,18);tag=Marshal.ReadInt32(format,24);}
                        if(!((tag==3&&bits==32)||(tag==1&&(bits==16||bits==24||bits==32))))throw new NotSupportedException("PCM format");
                        audio.Initialize(0,0x20000,1200000,0,format,IntPtr.Zero);
                    } finally {Marshal.FreeCoTaskMem(format);}
                    g=typeof(Capture).GUID; reader=(Capture)audio.GetService(ref g);
                    audio.Start();
                    Status(new {type="ready",label=Name(d),rate=rate,channels=channels,bits=valid,fp=tag==3,revision=rev});
                    var pcm=new byte[rate*stride];
                    var samples=new float[rate*2]; int cursor=0;
                    var watch=Stopwatch.StartNew();
                    int tick=0;
                    while(Valid(rev)){
                        while(Valid(rev)&&reader.GetNextPacketSize()>0){
                            IntPtr buf; uint frames,flags;
                            reader.GetBuffer(out buf,out frames,out flags,IntPtr.Zero,IntPtr.Zero);
                            int n=(int)frames;
                            try{
                                if((flags&2)!=0)Array.Clear(pcm,0,n*stride);
                                else Marshal.Copy(buf,pcm,0,n*stride);
                            } finally{reader.ReleaseBuffer(frames);}
                            int size=bits/8;
                            if(channels==2&&tag==3&&stride==8){Buffer.BlockCopy(pcm,0,samples,cursor*4,n*8);cursor+=n*2;}
                            else for(int i=0;i<n;i++)for(int ch=0;ch<2;ch++) {
                                int p=i*stride+(channels>1?ch*size:0);
                                samples[cursor++]=tag==3?BitConverter.ToSingle(pcm,p):
                                    bits==16?BitConverter.ToInt16(pcm,p)/32768f:
                                    bits==24?((pcm[p]<<8)|(pcm[p+1]<<16)|(pcm[p+2]<<24))/2147483648f:
                                    BitConverter.ToInt32(pcm,p)/2147483648f;
                            }
                            if(cursor>=rate/20) {
                                byte[] bytes=new byte[cursor*4];Buffer.BlockCopy(samples,0,bytes,0,bytes.Length);
                                if(Valid(rev))Audio("pcm"+rev+"|"+Convert.ToBase64String(bytes));
                                cursor=0;
                            }
                        }
                        if(watch.ElapsedMilliseconds>=1500){
                            watch.Restart();
                            if(d.GetState()!=1) break;
                            if(id==""){
                                Device now=e.GetDefaultAudioEndpoint(0,1);
                                try{if(now.GetId()!=uid)break;}finally{Release(now);}
                            }
                            if(++tick%4==0)List(e);
                        }
                        Thread.Sleep(7);
                    }
                } catch(Exception ex){
                    if(Valid(rev))Status(new {type="error",code=ex.HResult.ToString("X8")});
                    for(int t=0;t<25&&Valid(rev);t++)Thread.Sleep(100);
                } finally {
                    if(audio!=null)try{audio.Stop();}catch{}
                    Release(reader);Release(audio);Release(d);Release(e);
                }
            }
        }
    }
}


