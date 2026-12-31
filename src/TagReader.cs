using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;

namespace Helios {
    /// <summary>
    /// Unified metadata returned by <see cref="TagReader"/>. Missing strings are empty (never null),
    /// missing numeric values are zero. No tag value is ever used as a file path or executed.
    /// </summary>
    public class TagData {
        public string title;
        public string artist;
        public string album;
        public string track;
        public string disc;
        public string year;
        public string genre;
        public string source;
        public string coverMime;
        public long durationMs;
        public int sampleRate;
        public int bits;
        public int channels;
        public int coverOffset;
        public int coverLength;
        public byte[] coverBytes;

        // Helpful additions for callers; they do not change the fields above.
        public string date;          // full date as stored (year is the 4-digit extraction)
        public string albumArtist;
        public string comment;
        public string lyrics;
        public string format;        // container family: FLAC / MP3 / MP4 / OGG / WAV
        public string codec;         // best-effort codec / sample-entry identifier
        public string tagSource;     // tag family or exact standard found
        public int bitrateKbps;      // MP3 first-frame/average estimate, when known
        public int coverWidth;
        public int coverHeight;
        public int coverType;        // ID3 / FLAC picture type (3 = front cover)

        // Internal, not part of the public API: tie-breaker for choosing a cover.
        internal int coverRank;
        internal string id3Tdat;
        internal bool id3DateStrong;

        public TagData() {
            title = ""; artist = ""; album = ""; track = ""; disc = ""; year = ""; genre = "";
            source = ""; coverMime = "";
            date = ""; albumArtist = ""; comment = ""; lyrics = ""; format = ""; codec = ""; tagSource = "";
            coverOffset = -1;
        }
    }

    /// <summary>
    /// Dependency-free, read-only tag and cover-art reader for local audio containers.
    /// Works on old C# 5 / .NET Framework 4.x compilers. Nothing is written to disk and no
    /// network, shell, codec or third-party library is used.
    ///
    /// coverOffset is the source byte index (file-absolute in Read, data-relative in ReadBytes)
    /// where coverBytes is stored contiguously, or -1 when the image was decoded/derived from
    /// another representation (for example ID3 unsynchronisation or a base64 Ogg picture).
    /// coverLength is always coverBytes.Length (0 when there is no cover).
    /// </summary>
    public static class TagReader {
        const int MaxCoverBytes = 20 * 1024 * 1024;
        const int MaxId3TagBytes = 64 * 1024 * 1024;
        const int MaxMoovBytes = 128 * 1024 * 1024;
        const int MaxListChunkBytes = 16 * 1024 * 1024;
        const int MaxVorbisPacketBytes = 36 * 1024 * 1024;
        const int MaxPictureBlockBytes = MaxCoverBytes + 64 * 1024;

        static readonly Encoding Latin1 = Encoding.GetEncoding(28591);
        static readonly UTF8Encoding Utf8Strict = new UTF8Encoding(false, true);

        // ID3v1 / Winamp genre list, also used by the numeric MP4 "gnre" atom.
        static readonly string[] Genres = new string[] {
            "Blues","Classic Rock","Country","Dance","Disco","Funk","Grunge","Hip-Hop","Jazz","Metal",
            "New Age","Oldies","Other","Pop","R&B","Rap","Reggae","Rock","Techno","Industrial",
            "Alternative","Ska","Death Metal","Pranks","Soundtrack","Euro-Techno","Ambient","Trip-Hop","Vocal","Jazz+Funk",
            "Fusion","Trance","Classical","Instrumental","Acid","House","Game","Sound Clip","Gospel","Noise",
            "AlternRock","Bass","Soul","Punk","Space","Meditative","Instrumental Pop","Instrumental Rock","Ethnic","Gothic",
            "Darkwave","Techno-Industrial","Electronic","Pop-Folk","Eurodance","Dream","Southern Rock","Comedy","Cult","Gangsta",
            "Top 40","Christian Rap","Pop/Funk","Jungle","Native American","Cabaret","New Wave","Psychadelic","Rave","Showtunes",
            "Trailer","Lo-Fi","Tribal","Acid Punk","Acid Jazz","Polka","Retro","Musical","Rock & Roll","Hard Rock",
            "Folk","Folk-Rock","National Folk","Swing","Fast Fusion","Bebob","Latin","Revival","Celtic","Bluegrass",
            "Avantgarde","Gothic Rock","Progressive Rock","Psychedelic Rock","Symphonic Rock","Slow Rock","Big Band","Chorus","Easy Listening","Acoustic",
            "Humour","Speech","Chanson","Opera","Chamber Music","Sonata","Symphony","Booty Bass","Primus","Porn Groove",
            "Satire","Slow Jam","Club","Tango","Samba","Folklore","Ballad","Power Ballad","Rhythmic Soul","Freestyle",
            "Duet","Punk Rock","Drum Solo","A Capella","Euro-House","Dance Hall","Goa","Drum & Bass","Club-House","Hardcore",
            "Terror","Indie","BritPop","Negerpunk","Polsk Punk","Beat","Christian Gangsta Rap","Heavy Metal","Black Metal","Crossover",
            "Contemporary Christian","Christian Rock","Merengue","Salsa","Thrash Metal","Anime","JPop","Synthpop",
            "Abstract","Art Rock","Baroque","Bhangra","Big Beat","Breakbeat","Chillout","Downtempo","Dub","EBM",
            "Eclectic","Electro","Electroclash","Emo","Experimental","Garage","Global","IDM","Illbient","Industro-Goth",
            "Jam Band","Krautrock","Leftfield","Lounge","Math Rock","New Romantic","Nu-Breakz","Post-Punk","Post-Rock","Psytrance",
            "Shoegaze","Space Rock","Trop Rock","World Music","Neo-Classical","Audiobook","Audio Theatre","Neue Deutsche Welle","Podcast","Indie Rock",
            "G-Funk","Dubstep","Garage Rock","Psybient"
        };

        // ------------------------------------------------------------------ public API

        /// <summary>Reads a local file without ever throwing to the caller. Returns null if the path cannot be opened or is not a recognised container.</summary>
        public static TagData Read(string path) {
            FileStream fs = null;
            try {
                if (string.IsNullOrEmpty(path)) return null;
                fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 65536, FileOptions.RandomAccess);
                ByteSource src = new StreamByteSource(fs);
                TagData d = new TagData();
                try {
                    ParseAny(src, d);
                } catch {
                    // Keep whatever was already decoded; malformed fields must not escape.
                }
                return Recognized(d) ? d : null;
            } catch {
                return null;
            } finally {
                if (fs != null) {
                    try { fs.Dispose(); } catch { }
                }
            }
        }

        /// <summary>Reads from an in-memory container without ever throwing to the caller. The input array is never modified.</summary>
        public static TagData ReadBytes(byte[] data) {
            try {
                if (data == null || data.Length == 0) return null;
                TagData d = new TagData();
                try {
                    ParseAny(new ArrayByteSource(data), d);
                } catch {
                    // Partial result is intentional.
                }
                return Recognized(d) ? d : null;
            } catch {
                return null;
            }
        }

        static bool Recognized(TagData d) {
            return d != null && (!string.IsNullOrEmpty(d.format) || !string.IsNullOrEmpty(d.source));
        }

        static void ParseAny(ByteSource src, TagData d) {
            long len = src.Length;
            if (len < 4) return;
            byte[] h = ReadExact(src, 0, (int)Math.Min(16L, len));
            if (h == null || h.Length < 4) return;

            if (h.Length >= 4 && h[0] == 'f' && h[1] == 'L' && h[2] == 'a' && h[3] == 'C') {
                d.format = "FLAC"; d.codec = "FLAC"; d.source = "FLAC";
                ParseFlac(src, d);
                return;
            }
            if (h.Length >= 10 && h[0] == 'I' && h[1] == 'D' && h[2] == '3') {
                d.format = "MP3"; d.codec = "MP3";
                ParseMp3(src, d);
                return;
            }
            if (h.Length >= 4 && h[0] == 'O' && h[1] == 'g' && h[2] == 'g' && h[3] == 'S') {
                d.format = "OGG"; d.source = "OGG";
                ParseOgg(src, d);
                return;
            }
            if (h.Length >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F' && h[8] == 'W' && h[9] == 'A' && h[10] == 'V' && h[11] == 'E') {
                d.format = "WAV"; d.source = "WAV";
                ParseWav(src, d);
                return;
            }
            if (h.Length >= 8 && LooksLikeMp4Top(h)) {
                d.format = "MP4"; d.source = "MP4";
                ParseMp4(src, d);
                return;
            }
            // Raw MPEG audio without an ID3v2 header.
            if (h.Length >= 2 && h[0] == 0xFF && (h[1] & 0xE0) == 0xE0) {
                d.format = "MP3"; d.codec = "MP3"; d.source = "MP3";
                ParseMp3(src, d);
                return;
            }
        }

        static bool LooksLikeMp4Top(byte[] h) {
            if (h.Length < 8) return false;
            string t = Latin1.GetString(h, 4, 4);
            switch (t) {
                case "ftyp": case "moov": case "mdat": case "free": case "skip": case "wide":
                case "pnot": case "uuid": case "styp": case "sidx": case "moof": case "pdin": case "meta":
                    return true;
            }
            return false;
        }

        // ------------------------------------------------------------------ byte sources and small helpers

        abstract class ByteSource {
            public abstract long Length { get; }
            public abstract int Read(long offset, byte[] buffer, int bufferOffset, int count);
        }

        sealed class StreamByteSource : ByteSource {
            readonly FileStream stream;
            readonly long length;
            public StreamByteSource(FileStream fs) { stream = fs; length = fs.Length; }
            public override long Length { get { return length; } }
            public override int Read(long offset, byte[] buffer, int bufferOffset, int count) {
                if (count <= 0) return 0;
                if (offset < 0 || offset >= length || buffer == null || bufferOffset < 0 || bufferOffset + count > buffer.Length) return 0;
                long avail = length - offset;
                if (count > avail) count = (int)avail;
                stream.Position = offset;
                int total = 0;
                while (total < count) {
                    int n = stream.Read(buffer, bufferOffset + total, count - total);
                    if (n <= 0) break;
                    total += n;
                }
                return total;
            }
        }

        sealed class ArrayByteSource : ByteSource {
            readonly byte[] data;
            public ArrayByteSource(byte[] bytes) { data = bytes; }
            public override long Length { get { return data.Length; } }
            public override int Read(long offset, byte[] buffer, int bufferOffset, int count) {
                if (count <= 0) return 0;
                if (offset < 0 || offset >= data.Length || buffer == null || bufferOffset < 0 || bufferOffset + count > buffer.Length) return 0;
                int avail = data.Length - (int)offset;
                if (count > avail) count = avail;
                Buffer.BlockCopy(data, (int)offset, buffer, bufferOffset, count);
                return count;
            }
        }

        static byte[] ReadExact(ByteSource src, long offset, int count) {
            if (count < 0 || offset < 0 || offset + (long)count > src.Length) return null;
            if (count == 0) return new byte[0];
            byte[] b = new byte[count];
            int got = src.Read(offset, b, 0, count);
            if (got != count) return null;
            return b;
        }

        static byte[] ReadUpTo(ByteSource src, long offset, int count) {
            if (count <= 0 || offset < 0 || offset >= src.Length) return new byte[0];
            long avail = src.Length - offset;
            if (count > avail) count = (int)avail;
            byte[] b = new byte[count];
            int got = src.Read(offset, b, 0, count);
            if (got == count) return b;
            if (got <= 0) return new byte[0];
            byte[] r = new byte[got];
            Buffer.BlockCopy(b, 0, r, 0, got);
            return r;
        }

        static uint U16be(byte[] b, int p) { return (uint)((b[p] << 8) | b[p + 1]); }
        static uint U32be(byte[] b, int p) { return ((uint)b[p] << 24) | ((uint)b[p + 1] << 16) | ((uint)b[p + 2] << 8) | b[p + 3]; }
        static ulong U64be(byte[] b, int p) { return ((ulong)U32be(b, p) << 32) | U32be(b, p + 4); }
        static uint U16le(byte[] b, int p) { return (uint)(b[p] | (b[p + 1] << 8)); }
        static uint U32le(byte[] b, int p) { return (uint)(b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)); }
        static ulong U64le(byte[] b, int p) { return (ulong)U32le(b, p) | ((ulong)U32le(b, p + 4) << 32); }

        static long RoundMs(double ms) {
            if (double.IsNaN(ms) || double.IsInfinity(ms) || ms <= 0) return 0;
            if (ms >= 9.0e18) return long.MaxValue;
            return (long)(ms + 0.5);
        }

        static long RoundMs(ulong units, int rate) {
            if (rate <= 0) return 0;
            return RoundMs((double)units * 1000.0 / (double)rate);
        }

        static string Clean(string s) {
            if (string.IsNullOrEmpty(s)) return "";
            return s.Trim('\0', '\uFEFF').Trim();
        }

        static void SetIfEmpty(ref string slot, string value) {
            if (!string.IsNullOrEmpty(slot)) return;
            value = Clean(value);
            if (value.Length > 0) slot = value;
        }

        static void AppendArtist(TagData d, string value) {
            value = Clean(value);
            if (value.Length == 0) return;
            if (d.artist.Length == 0) d.artist = value;
            else if (d.artist != value) d.artist = d.artist + " / " + value;
        }

        static bool IsAsciiDigit(char c) { return c >= '0' && c <= '9'; }

        static string ExtractYear(string raw) {
            raw = Clean(raw);
            if (raw.Length == 0) return "";
            for (int i = 0; i < raw.Length; i++) {
                if (!IsAsciiDigit(raw[i])) continue;
                int j = i;
                while (j < raw.Length && IsAsciiDigit(raw[j])) j++;
                if (j - i >= 4) return raw.Substring(i, 4);
                i = j - 1;
            }
            return raw;
        }

        static void SetDate(TagData d, string raw, bool strong) {
            raw = Clean(raw);
            if (raw.Length == 0) return;
            if (!strong && d.date.Length > 0) return;
            d.date = raw;
            d.year = ExtractYear(raw);
        }

        // ID3v2.2/v2.3 store the calendar day as TDAT/TDA = DDMM next to TYER.
        static void ComposeId3Calendar(TagData d) {
            if (d.id3DateStrong || d.year.Length != 4 || d.id3Tdat == null) return;
            string t = Clean(d.id3Tdat);
            if (t.Length < 4 || !IsAsciiDigit(t[0]) || !IsAsciiDigit(t[1]) || !IsAsciiDigit(t[2]) || !IsAsciiDigit(t[3])) return;
            int day = (t[0] - '0') * 10 + (t[1] - '0');
            int month = (t[2] - '0') * 10 + (t[3] - '0');
            if (month < 1 || month > 12 || day < 1 || day > 31) return;
            d.date = d.year + "-" + month.ToString("00", CultureInfo.InvariantCulture) + "-" + day.ToString("00", CultureInfo.InvariantCulture);
        }

        static string GenreName(int index) {
            if (index < 0 || index >= Genres.Length) return "";
            return Genres[index];
        }

        static string DecodeLegacy(byte[] b, int offset, int count) {
            try { return Encoding.GetEncoding("gb18030").GetString(b, offset, count); }
            catch {
                try { return Encoding.Default.GetString(b, offset, count); }
                catch { return Latin1.GetString(b, offset, count); }
            }
        }

        // ------------------------------------------------------------------ cover helpers

        static string SniffMime(byte[] b, int offset, int count) {
            if (b == null || offset < 0 || count <= 0 || offset + count > b.Length) return "";
            if (count >= 3 && (b[offset] & 0xFF) == 0xFF && (b[offset + 1] & 0xFF) == 0xD8 && (b[offset + 2] & 0xFF) == 0xFF) return "image/jpeg";
            if (count >= 8 && b[offset] == 0x89 && b[offset + 1] == 0x50 && b[offset + 2] == 0x4E && b[offset + 3] == 0x47 && b[offset + 4] == 0x0D && b[offset + 5] == 0x0A && b[offset + 6] == 0x1A && b[offset + 7] == 0x0A) return "image/png";
            if (count >= 6 && b[offset] == 'G' && b[offset + 1] == 'I' && b[offset + 2] == 'F' && b[offset + 3] == '8' && (b[offset + 4] == '7' || b[offset + 4] == '9') && b[offset + 5] == 'a') return "image/gif";
            if (count >= 2 && b[offset] == 'B' && b[offset + 1] == 'M') return "image/bmp";
            if (count >= 12 && b[offset] == 'R' && b[offset + 1] == 'I' && b[offset + 2] == 'F' && b[offset + 3] == 'F' && b[offset + 8] == 'W' && b[offset + 9] == 'E' && b[offset + 10] == 'B' && b[offset + 11] == 'P') return "image/webp";
            return "";
        }

        static string NormalizeMime(string mime, byte[] data) {
            mime = (mime ?? "").Trim().ToLowerInvariant();
            if (mime == "image/jpg" || mime == "image/pjpeg") mime = "image/jpeg";
            else if (mime == "image/x-png") mime = "image/png";
            string sniff = SniffMime(data, 0, data.Length);
            if (sniff.Length > 0 && (mime.Length == 0 || mime.StartsWith("image/") || mime == "application/octet-stream")) mime = sniff;
            return mime;
        }

        static void OfferCover(TagData d, byte[] bytes, string mime, int type, int width, int height, long offset, int rank) {
            if (bytes == null || bytes.Length == 0 || bytes.Length > MaxCoverBytes) return;
            bool newFront = type == 3;
            bool oldFront = d.coverBytes != null && d.coverType == 3;
            bool take = d.coverBytes == null;
            if (!take && newFront && !oldFront) take = true;
            if (!take && newFront == oldFront && rank > d.coverRank) take = true;
            if (!take) return;
            d.coverBytes = bytes;
            d.coverMime = NormalizeMime(mime, bytes);
            d.coverType = type;
            d.coverWidth = width > 0 ? width : 0;
            d.coverHeight = height > 0 ? height : 0;
            d.coverLength = bytes.Length;
            d.coverOffset = (offset >= 0 && offset <= (long)int.MaxValue) ? (int)offset : -1;
            d.coverRank = rank;
        }

        // ------------------------------------------------------------------ Vorbis comments and FLAC pictures

        static void ParseVorbisComments(byte[] b, int start, int end, TagData d) {
            if (b == null || start < 0 || end > b.Length || end - start < 8) return;
            int p = start;
            uint vendorLen = U32le(b, p); p += 4;
            if ((ulong)vendorLen > (ulong)(end - p)) return;
            p += (int)vendorLen;
            if (end - p < 4) return;
            uint count = U32le(b, p); p += 4;
            string coverArt = "";
            string coverArtMime = "";
            string dateVal = "";
            string yearVal = "";
            uint seen = 0;
            int commentGuard = 0;
            while (seen < count && end - p >= 4 && commentGuard++ < 1000000) {
                uint len = U32le(b, p); p += 4;
                if ((ulong)len > (ulong)(end - p)) break;
                int vlen = (int)len;
                int eq = -1;
                for (int i = 0; i < vlen; i++) { if (b[p + i] == (byte)'=') { eq = i; break; } }
                if (eq > 0) {
                    string key = Encoding.ASCII.GetString(b, p, eq).Trim().ToUpperInvariant();
                    string val = Encoding.UTF8.GetString(b, p + eq + 1, vlen - eq - 1);
                    switch (key) {
                        case "TITLE": SetIfEmpty(ref d.title, val); break;
                        case "ARTIST": AppendArtist(d, val); break;
                        case "ALBUM": SetIfEmpty(ref d.album, val); break;
                        case "ALBUMARTIST": case "ALBUM ARTIST": SetIfEmpty(ref d.albumArtist, val); break;
                        case "TRACKNUMBER": case "TRACK": SetIfEmpty(ref d.track, val); break;
                        case "DISCNUMBER": case "DISC": SetIfEmpty(ref d.disc, val); break;
                        case "DATE": if (Clean(val).Length > 0) dateVal = val; break;
                        case "YEAR": if (yearVal.Length == 0) yearVal = val; break;
                        case "GENRE": SetIfEmpty(ref d.genre, val); break;
                        case "COMMENT": case "DESCRIPTION": SetIfEmpty(ref d.comment, val); break;
                        case "LYRICS": case "UNSYNCEDLYRICS": SetIfEmpty(ref d.lyrics, val); break;
                        case "COVERARTMIME": coverArtMime = Clean(val); break;
                        case "COVERART": if (coverArt.Length == 0) coverArt = val; break;
                        case "METADATA_BLOCK_PICTURE":
                            if (val.Length <= ((MaxPictureBlockBytes + 2) / 3) * 4 + 1024) {
                                try {
                                    byte[] raw = Convert.FromBase64String(val);
                                    if (raw.Length <= MaxPictureBlockBytes) ParseFlacPicture(raw, 0, raw.Length, d, -1, 1);
                                } catch { }
                            }
                            break;
                    }
                }
                p += vlen;
                seen++;
            }
            if (d.date.Length == 0) {
                if (Clean(dateVal).Length > 0) SetDate(d, dateVal, true);
                else if (Clean(yearVal).Length > 0) SetDate(d, yearVal, true);
            }
            if (coverArt.Length > 0 && coverArt.Length <= ((MaxCoverBytes + 2) / 3) * 4 + 1024) {
                try {
                    byte[] img = Convert.FromBase64String(coverArt);
                    if (img.Length > 0 && img.Length <= MaxCoverBytes) OfferCover(d, img, coverArtMime, 0, 0, 0, -1, 1);
                } catch { }
            }
        }

        static void ParseFlacPicture(byte[] b, int start, int end, TagData d, long sourceOffset, int rank) {
            if (b == null || start < 0 || end > b.Length || end - start < 32) return;
            int p = start;
            uint type = U32be(b, p); p += 4;
            uint mlen = U32be(b, p); p += 4;
            if ((ulong)mlen > (ulong)(end - p)) return;
            string mime = Latin1.GetString(b, p, (int)mlen); p += (int)mlen;
            if (end - p < 4) return;
            uint dlen = U32be(b, p); p += 4;
            if ((ulong)dlen > (ulong)(end - p)) return;
            p += (int)dlen; // description
            if (end - p < 20) return;
            uint width = U32be(b, p); p += 4;
            uint height = U32be(b, p); p += 4;
            p += 4; // color depth
            p += 4; // indexed colors
            uint dataLen = U32be(b, p); p += 4;
            mime = mime.Trim();
            if (mime == "-->" || mime.Length > 255) return; // URL, not embedded artwork
            if (dataLen == 0 || dataLen > (uint)MaxCoverBytes) return;
            if ((ulong)dataLen > (ulong)(end - p)) return;
            byte[] img = new byte[(int)dataLen];
            Buffer.BlockCopy(b, p, img, 0, (int)dataLen);
            long abs = sourceOffset >= 0 ? sourceOffset + p : -1;
            OfferCover(d, img, mime, type > 0x7FFFFFFF ? 0 : (int)type, width > 1000000 ? 0 : (int)width, height > 1000000 ? 0 : (int)height, abs, rank);
        }

        // ------------------------------------------------------------------ FLAC

        static void ParseStreamInfo(byte[] b, TagData d) {
            if (b == null || b.Length < 34) return;
            int sampleRate = ((b[10] & 0xFF) << 12) | ((b[11] & 0xFF) << 4) | ((b[12] & 0xF0) >> 4);
            int channels = ((b[12] & 0x0E) >> 1) + 1;
            int bits = (((b[12] & 0x01) << 4) | ((b[13] & 0xF0) >> 4)) + 1;
            long totalSamples = ((long)(b[13] & 0x0F) << 32) | (long)U32be(b, 14);
            if (channels >= 1 && channels <= 8) d.channels = channels;
            if (bits >= 1 && bits <= 32) d.bits = bits;
            if (sampleRate > 0) {
                d.sampleRate = sampleRate;
                if (totalSamples > 0) d.durationMs = RoundMs((double)totalSamples * 1000.0 / (double)sampleRate);
            }
        }

        static void ParseFlac(ByteSource src, TagData d) {
            long len = src.Length;
            long pos = 4;
            int blocks = 0;
            while (pos + 4 <= len && blocks < 100000) {
                byte[] bh = ReadExact(src, pos, 4);
                if (bh == null) break;
                pos += 4;
                bool last = (bh[0] & 0x80) != 0;
                int type = bh[0] & 0x7F;
                int blen = ((bh[1] & 0xFF) << 16) | ((bh[2] & 0xFF) << 8) | (bh[3] & 0xFF);
                if (pos + blen > len) {
                    // Keep STREAMINFO from a truncated file when its fixed 34 bytes survive.
                    if (type == 0 && pos + 34 <= len) {
                        byte[] si = ReadExact(src, pos, 34);
                        if (si != null) ParseStreamInfo(si, d);
                    }
                    break;
                }
                if (type == 0) {
                    byte[] si = ReadExact(src, pos, Math.Min(blen, 34));
                    if (si != null) ParseStreamInfo(si, d);
                } else if (type == 4) {
                    if (blen <= MaxVorbisPacketBytes) {
                        byte[] b = ReadExact(src, pos, blen);
                        if (b != null) {
                            ParseVorbisComments(b, 0, b.Length, d);
                            if (d.tagSource.Length == 0) d.tagSource = "Vorbis Comment";
                        }
                    }
                } else if (type == 6) {
                    if (blen <= MaxPictureBlockBytes) {
                        byte[] b = ReadExact(src, pos, blen);
                        if (b != null) ParseFlacPicture(b, 0, b.Length, d, pos, 2);
                    }
                }
                pos += blen;
                blocks++;
                if (last || type == 127) break;
            }
            if (d.tagSource.Length == 0) d.tagSource = "FLAC STREAMINFO";
        }

        // ------------------------------------------------------------------ ID3v2 text decoding

        static bool IsEncodedWide(int encoding) { return encoding == 1 || encoding == 2; }

        static bool GuessBigEndianUtf16(byte[] b, int start, int end) {
            int evenZero = 0, oddZero = 0;
            for (int i = start; i + 1 < end; i += 2) {
                if (b[i] == 0) evenZero++;
                if (b[i + 1] == 0) oddZero++;
            }
            return evenZero >= oddZero; // ASCII-like BE has zero high bytes at even indices
        }

        static List<string> DecodeTextValues(byte[] b, int start, int end, int encoding) {
            List<string> vals = new List<string>();
            if (b == null || start < 0 || end > b.Length || end <= start) return vals;
            if (IsEncodedWide(encoding)) {
                bool big = encoding == 2 ? true : GuessBigEndianUtf16(b, start, end);
                StringBuilder sb = new StringBuilder();
                int p = start;
                while (p + 1 < end) {
                    if (encoding == 1 && b[p] == 0xFE && b[p + 1] == 0xFF) {
                        if (sb.Length > 0) { vals.Add(Clean(sb.ToString())); sb.Length = 0; }
                        big = true; p += 2; continue;
                    }
                    if (encoding == 1 && b[p] == 0xFF && b[p + 1] == 0xFE) {
                        if (sb.Length > 0) { vals.Add(Clean(sb.ToString())); sb.Length = 0; }
                        big = false; p += 2; continue;
                    }
                    if (encoding == 2 && b[p] == 0xFE && b[p + 1] == 0xFF && p == start) {
                        p += 2; continue;
                    }
                    int unit = big ? ((b[p] << 8) | b[p + 1]) : (b[p] | (b[p + 1] << 8));
                    if (unit == 0) {
                        vals.Add(Clean(sb.ToString())); sb.Length = 0;
                    } else {
                        sb.Append((char)unit);
                    }
                    p += 2;
                }
                if (sb.Length > 0) vals.Add(Clean(sb.ToString()));
            } else {
                int seg = start;
                for (int p = start; p <= end; p++) {
                    if (p == end || b[p] == 0) {
                        if (p > seg) {
                            string s;
                            if (encoding == 3) s = Encoding.UTF8.GetString(b, seg, p - seg);
                            else s = Latin1.GetString(b, seg, p - seg);
                            vals.Add(Clean(s));
                        }
                        seg = p + 1;
                    }
                }
            }
            return vals;
        }

        static string JoinValues(List<string> vals) {
            if (vals == null || vals.Count == 0) return "";
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < vals.Count; i++) {
                string v = Clean(vals[i]);
                if (v.Length == 0) continue;
                if (sb.Length > 0) sb.Append(" / ");
                sb.Append(v);
            }
            return sb.ToString();
        }

        static string DecodeFrameText(byte[] payload, int start, int length) {
            if (payload == null || start < 0 || length <= start || start + length > payload.Length) return "";
            int enc = payload[start];
            if (enc < 0 || enc > 3) return Clean(Latin1.GetString(payload, start + 1, length - 1));
            return JoinValues(DecodeTextValues(payload, start + 1, start + length, enc));
        }

        static int FindTerminator(byte[] b, int start, int end, int encoding) {
            if (IsEncodedWide(encoding)) {
                for (int p = start; p + 1 < end; p += 2) {
                    if (b[p] == 0 && b[p + 1] == 0) return p;
                }
                return -1;
            }
            for (int p = start; p < end; p++) if (b[p] == 0) return p;
            return -1;
        }

        static string DecodePictureDescription(byte[] b, int start, int end, int encoding) {
            int enc = encoding;
            if (enc < 0 || enc > 3) return "";
            return JoinValues(DecodeTextValues(b, start, end, enc));
        }

        // ------------------------------------------------------------------ ID3v2.2 / v2.3 / v2.4

        static bool ReadSynchsafe(byte[] b, int p, out int value) {
            value = 0;
            if (p < 0 || p + 4 > b.Length) return false;
            for (int i = 0; i < 4; i++) if ((b[p + i] & 0x80) != 0) return false;
            value = ((b[p] & 0x7F) << 21) | ((b[p + 1] & 0x7F) << 14) | ((b[p + 2] & 0x7F) << 7) | (b[p + 3] & 0x7F);
            return true;
        }

        static int SynchsafeNoCheck(byte[] b, int p) {
            return ((b[p] & 0x7F) << 21) | ((b[p + 1] & 0x7F) << 14) | ((b[p + 2] & 0x7F) << 7) | (b[p + 3] & 0x7F);
        }

        static bool IsId3FrameId(byte[] b, int p, int len) {
            for (int i = 0; i < len; i++) {
                byte c = b[p + i];
                if (!((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9'))) return false;
            }
            return true;
        }

        static byte[] Deunsync(byte[] raw, int offset, int count, out bool changed) {
            changed = false;
            if (count <= 0) return new byte[0];
            byte[] tmp = new byte[count];
            int w = 0;
            for (int i = 0; i < count; i++) {
                byte v = raw[offset + i];
                tmp[w++] = v;
                if (v == 0xFF && i + 1 < count && raw[offset + i + 1] == 0x00) {
                    i++;
                    changed = true;
                }
            }
            if (!changed) return tmp;
            byte[] r = new byte[w];
            Buffer.BlockCopy(tmp, 0, r, 0, w);
            return r;
        }

        static bool ReadId3Header(byte[] h, int off, out int major, out int revision, out int flags, out int size) {
            major = revision = flags = size = 0;
            if (h == null || off < 0 || off + 10 > h.Length) return false;
            if (h[off] != 'I' || h[off + 1] != 'D' || h[off + 2] != '3') return false;
            major = h[off + 3]; revision = h[off + 4]; flags = h[off + 5];
            if (major != 2 && major != 3 && major != 4) return false;
            if (revision == 0xFF) return false;
            if (!ReadSynchsafe(h, off + 6, out size)) return false;
            return true;
        }

        static string Id3VersionName(int major) {
            if (major == 2) return "ID3v2.2";
            if (major == 3) return "ID3v2.3";
            if (major == 4) return "ID3v2.4";
            return "ID3v2";
        }

        static void ParseId3PictureFrame(string id, byte[] pl, long absPayload, TagData d) {
            if (pl == null || pl.Length < 4) return;
            int enc = pl[0];
            if (enc < 0 || enc > 3) enc = 0;
            int p;
            string mime;
            int picType;
            if (id == "PIC") {
                if (pl.Length < 7) return;
                string fmt = Latin1.GetString(pl, 1, 3).Trim().Trim('\0');
                string ft = fmt.ToUpperInvariant();
                if (ft == "JPG" || ft == "JPEG") mime = "image/jpeg";
                else if (ft == "PNG") mime = "image/png";
                else if (ft == "GIF") mime = "image/gif";
                else if (ft == "BMP") mime = "image/bmp";
                else mime = ft.Length == 0 ? "" : "image/" + ft.ToLowerInvariant();
                picType = pl[4] & 0xFF;
                p = 5;
            } else {
                int mimeEnd = -1;
                for (int i = 1; i < pl.Length; i++) { if (pl[i] == 0) { mimeEnd = i; break; } }
                if (mimeEnd < 1) return;
                mime = Latin1.GetString(pl, 1, mimeEnd - 1).Trim();
                p = mimeEnd + 1;
                if (p >= pl.Length) return;
                picType = pl[p] & 0xFF;
                p++;
            }
            int descEnd = FindTerminator(pl, p, pl.Length, enc);
            if (descEnd < 0) return;
            p = descEnd + (IsEncodedWide(enc) ? 2 : 1);
            if (p >= pl.Length) return;
            int imgLen = pl.Length - p;
            if (imgLen <= 0 || imgLen > MaxCoverBytes) return;
            byte[] img = new byte[imgLen];
            Buffer.BlockCopy(pl, p, img, 0, imgLen);
            long abs = absPayload >= 0 ? absPayload + p : -1;
            OfferCover(d, img, mime, picType, 0, 0, abs, 2);
        }

        static bool ParseId3CommentLike(byte[] pl, bool isLyrics, out string text) {
            text = "";
            if (pl == null || pl.Length < 5) return false;
            int enc = pl[0];
            if (enc < 0 || enc > 3) enc = 0;
            // bytes 1..3 are the language code
            int descEnd = FindTerminator(pl, 4, pl.Length, enc);
            if (descEnd < 0) return false;
            string desc = DecodePictureDescription(pl, 4, descEnd, enc);
            int p = descEnd + (IsEncodedWide(enc) ? 2 : 1);
            if (p >= pl.Length) return false;
            if (!isLyrics && (desc.StartsWith("iTunNORM", StringComparison.OrdinalIgnoreCase) || desc.StartsWith("iTunSMPB", StringComparison.OrdinalIgnoreCase))) return false;
            text = JoinValues(DecodeTextValues(pl, p, pl.Length, enc));
            return text.Length > 0;
        }

        static void ProcessId3Frame(string id, byte[] pl, long absPayload, TagData d) {
            if (pl == null || id == null) return;
            switch (id) {
                case "TIT2": case "TT2":
                    SetIfEmpty(ref d.title, DecodeFrameText(pl, 0, pl.Length)); break;
                case "TPE1": case "TP1":
                    AppendArtist(d, DecodeFrameText(pl, 0, pl.Length)); break;
                case "TALB": case "TAL":
                    SetIfEmpty(ref d.album, DecodeFrameText(pl, 0, pl.Length)); break;
                case "TRCK": case "TRK":
                    SetIfEmpty(ref d.track, DecodeFrameText(pl, 0, pl.Length)); break;
                case "TPOS": case "TPA":
                    SetIfEmpty(ref d.disc, DecodeFrameText(pl, 0, pl.Length)); break;
                case "TDRC":
                    {
                        string rawDate = DecodeFrameText(pl, 0, pl.Length);
                        if (Clean(rawDate).Length > 0) {
                            SetDate(d, rawDate, true);
                            d.id3DateStrong = true;
                        }
                    }
                    break;
                case "TYER": case "TYE":
                    if (!d.id3DateStrong) {
                        SetDate(d, DecodeFrameText(pl, 0, pl.Length), true);
                        ComposeId3Calendar(d);
                    }
                    break;
                case "TDAT": case "TDA":
                    d.id3Tdat = DecodeFrameText(pl, 0, pl.Length);
                    ComposeId3Calendar(d);
                    break;
                case "TCON": case "TCO":
                    SetIfEmpty(ref d.genre, DecodeFrameText(pl, 0, pl.Length)); break;
                case "TPE2": case "TP2":
                    SetIfEmpty(ref d.albumArtist, DecodeFrameText(pl, 0, pl.Length)); break;
                case "USLT": case "ULT": {
                    string s;
                    if (ParseId3CommentLike(pl, true, out s)) SetIfEmpty(ref d.lyrics, s);
                    break;
                }
                case "COMM": case "COM": {
                    string s;
                    if (ParseId3CommentLike(pl, false, out s)) SetIfEmpty(ref d.comment, s);
                    break;
                }
                case "APIC": case "PIC":
                    ParseId3PictureFrame(id, pl, absPayload, d); break;
            }
        }

        static string MapV22(string id) {
            switch (id) {
                case "TT2": return "TIT2";
                case "TP1": return "TPE1";
                case "TAL": return "TALB";
                case "TRK": return "TRCK";
                case "TPA": return "TPOS";
                case "TYE": return "TYER";
                case "TDA": return "TDAT";
                case "TCO": return "TCON";
                case "TP2": return "TPE2";
                case "PIC": return "PIC";
                case "ULT": return "USLT";
                case "COM": return "COMM";
                default: return id;
            }
        }

        static bool NextFrameLooksValid(byte[] b, int pos, int end, int major) {
            if (pos == end) return true;
            if (pos < 0 || pos > end) return false;
            if (pos + (major == 2 ? 6 : 10) > end) return end - pos >= 0 && b[pos] == 0;
            if (b[pos] == 0) return true;
            int idLen = major == 2 ? 3 : 4;
            if (!IsId3FrameId(b, pos, idLen)) return false;
            int size;
            if (major == 4) {
                if (!ReadSynchsafe(b, pos + 4, out size)) return false;
            } else if (major == 3) {
                uint u = U32be(b, pos + 4);
                if (u > (uint)int.MaxValue) return false;
                size = (int)u;
            } else {
                size = ((b[pos + 3] & 0xFF) << 16) | ((b[pos + 4] & 0xFF) << 8) | (b[pos + 5] & 0xFF);
            }
            int hdr = major == 2 ? 6 : 10;
            return pos + hdr + size <= end;
        }

        static void ParseId3Frames(byte[] body, int start, int end, int major, long mapBase, bool tagUnsync, TagData d) {
            int p = start;
            int guard = 0;
            int headerSize = major == 2 ? 6 : 10;
            while (p + headerSize <= end && guard++ < 300000) {
                if (body[p] == 0) break;
                int idLen = major == 2 ? 3 : 4;
                if (!IsId3FrameId(body, p, idLen)) break;
                string id = Latin1.GetString(body, p, idLen);
                int rawSize;
                int fmtFlags = 0;
                int payloadStart;
                if (major == 2) {
                    rawSize = ((body[p + 3] & 0xFF) << 16) | ((body[p + 4] & 0xFF) << 8) | (body[p + 5] & 0xFF);
                    payloadStart = p + 6;
                } else if (major == 3) {
                    uint u = U32be(body, p + 4);
                    if (u > (uint)int.MaxValue) break;
                    rawSize = (int)u;
                    fmtFlags = body[p + 9];
                    payloadStart = p + 10;
                    if ((fmtFlags & 0xC0) != 0) { // compressed or encrypted: no decoder in this dependency-free reader
                        if (rawSize < 0 || payloadStart + rawSize > end) break;
                        p = payloadStart + rawSize; continue;
                    }
                    if ((fmtFlags & 0x20) != 0) { // grouping identity byte
                        if (rawSize < 1) { p = payloadStart + Math.Max(0, rawSize); continue; }
                    }
                } else {
                    payloadStart = p + 10;
                    int syncSize;
                    bool syncOk = ReadSynchsafe(body, p + 4, out syncSize);
                    uint normal = U32be(body, p + 4);
                    if (!syncOk) {
                        if (normal > (uint)int.MaxValue) break;
                        rawSize = (int)normal;
                    } else {
                        rawSize = syncSize;
                        if (normal != (uint)syncSize && normal <= (uint)int.MaxValue) {
                            // Some v2.4 writers used ordinary 32-bit frame sizes. Pick the one that lands on a valid next frame.
                            if (!NextFrameLooksValid(body, payloadStart + rawSize, end, major) && NextFrameLooksValid(body, payloadStart + (int)normal, end, major))
                                rawSize = (int)normal;
                        }
                    }
                    fmtFlags = body[p + 9];
                    if ((fmtFlags & 0x4C) != 0) { // grouping (0x40), compression (0x08), encryption (0x04)
                        if (rawSize < 0 || payloadStart + rawSize > end) break;
                        p = payloadStart + rawSize; continue;
                    }
                }
                if (rawSize < 0 || payloadStart + rawSize > end) break;
                bool isPictureFrame = (major == 2 && id == "PIC") || (major != 2 && id == "APIC");
                if (isPictureFrame && rawSize > MaxCoverBytes + 1024 * 1024) {
                    // No accepted picture can exceed the 20 MiB cap by more than a generous metadata allowance.
                    p = payloadStart + rawSize;
                    continue;
                }
                int prefix = 0;
                if (major == 3 && (fmtFlags & 0x20) != 0) prefix = 1;
                if (major == 4 && (fmtFlags & 0x01) != 0) prefix = 4; // data length indicator
                if (rawSize < prefix) { p = payloadStart + rawSize; continue; }
                bool needUnsync = tagUnsync || (major == 4 && (fmtFlags & 0x02) != 0);
                bool changed = false;
                byte[] rawPl;
                if (needUnsync) rawPl = Deunsync(body, payloadStart, rawSize, out changed);
                else {
                    rawPl = new byte[rawSize];
                    Buffer.BlockCopy(body, payloadStart, rawPl, 0, rawSize);
                }
                byte[] pl;
                if (prefix > 0) {
                    pl = new byte[rawPl.Length - prefix];
                    Buffer.BlockCopy(rawPl, prefix, pl, 0, pl.Length);
                } else pl = rawPl;
                long abs = -1;
                if (mapBase >= 0 && (!needUnsync || !changed)) abs = mapBase + payloadStart + prefix;
                ProcessId3Frame(major == 2 ? MapV22(id) : id, pl, abs, d);
                p = payloadStart + rawSize;
            }
        }

        static void ParseId3Buffer(byte[] b, int start, long absoluteBase, TagData d) {
            int major, revision, flags, tagSize;
            if (!ReadId3Header(b, start, out major, out revision, out flags, out tagSize)) return;
            d.tagSource = Id3VersionName(major);
            int payloadStart = start + 10;
            int payloadEnd = payloadStart + tagSize;
            if (payloadEnd < payloadStart || payloadEnd > b.Length) payloadEnd = b.Length;
            bool tagUnsync = (flags & 0x80) != 0;

            if (major == 2) {
                if ((flags & 0x40) != 0) return; // undefined whole-tag compression in v2.2
                ParseId3Frames(b, payloadStart, payloadEnd, 2, absoluteBase, tagUnsync, d);
                return;
            }

            int bodyStart = payloadStart;
            if ((flags & 0x40) != 0) {
                if (major == 3) {
                    if (payloadStart + 4 > payloadEnd) return;
                    uint ext = U32be(b, payloadStart);
                    if (ext > (uint)(payloadEnd - payloadStart - 4)) return;
                    bodyStart = payloadStart + 4 + (int)ext;
                } else {
                    if (payloadStart + 4 > payloadEnd) return;
                    int extSize = SynchsafeNoCheck(b, payloadStart);
                    if (extSize < 6 || payloadStart + extSize > payloadEnd) {
                        // Tolerate non-conforming extended headers by skipping the fixed size field only.
                        bodyStart = payloadStart + 4;
                    } else bodyStart = payloadStart + extSize;
                }
            }
            ParseId3Frames(b, bodyStart, payloadEnd, major, absoluteBase, tagUnsync, d);
        }

        // ------------------------------------------------------------------ MPEG audio properties

        sealed class Mp3FrameInfo {
            public int version;
            public int layer;
            public int bitrateKbps;
            public int sampleRate;
            public int channels;
            public int samplesPerFrame;
            public int frameLength;
            public bool hasCrc;
        }

        static bool ParseMp3Header(byte[] b, int p, out Mp3FrameInfo info) {
            info = null;
            if (b == null || p < 0 || p + 4 > b.Length) return false;
            if (b[p] != 0xFF || (b[p + 1] & 0xE0) != 0xE0) return false;
            int vCode = (b[p + 1] >> 3) & 3;
            int lCode = (b[p + 1] >> 1) & 3;
            if (vCode == 1 || lCode == 0) return false;
            int version = vCode == 3 ? 1 : (vCode == 2 ? 2 : 25);
            int layer = 4 - lCode;
            int brIdx = (b[p + 2] >> 4) & 15;
            int srIdx = (b[p + 2] >> 2) & 3;
            if (brIdx == 0 || brIdx == 15 || srIdx == 3) return false;
            int padding = (b[p + 2] >> 1) & 1;
            int mode = (b[p + 3] >> 6) & 3;
            int[] v1l1 = { 0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448 };
            int[] v1l2 = { 0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384 };
            int[] v1l3 = { 0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320 };
            int[] v2l1 = { 0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256 };
            int[] v2l23 = { 0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160 };
            int kbps;
            if (version == 1) kbps = layer == 1 ? v1l1[brIdx] : (layer == 2 ? v1l2[brIdx] : v1l3[brIdx]);
            else kbps = layer == 1 ? v2l1[brIdx] : v2l23[brIdx];
            int[] rates = { 44100, 48000, 32000 };
            int rate = rates[srIdx];
            if (version == 2) rate /= 2;
            else if (version == 25) rate /= 4;
            int spf;
            int frameLen;
            if (layer == 1) {
                spf = 384;
                frameLen = ((12 * kbps * 1000 / rate) + padding) * 4;
            } else if (layer == 2) {
                spf = 1152;
                frameLen = (144 * kbps * 1000 / rate) + padding;
            } else {
                spf = version == 1 ? 1152 : 576;
                frameLen = ((version == 1 ? 144 : 72) * kbps * 1000 / rate) + padding;
            }
            if (frameLen < 24) return false;
            info = new Mp3FrameInfo();
            info.version = version; info.layer = layer; info.bitrateKbps = kbps; info.sampleRate = rate;
            info.channels = mode == 3 ? 1 : 2; info.samplesPerFrame = spf; info.frameLength = frameLen;
            info.hasCrc = (b[p + 1] & 1) == 0;
            return true;
        }

        static bool CompatibleMp3(Mp3FrameInfo a, Mp3FrameInfo b) {
            return a.version == b.version && a.layer == b.layer && a.sampleRate == b.sampleRate;
        }

        static bool LookupMp3Frame(ByteSource src, long audioStart, out long frameOffset, out Mp3FrameInfo first) {
            frameOffset = -1; first = null;
            long len = src.Length;
            if (audioStart < 0 || audioStart + 4 > len) return false;
            int scanLen = (int)Math.Min(len - audioStart, 131072L);
            byte[] scan = ReadExact(src, audioStart, scanLen);
            if (scan == null || scan.Length < 4) return false;
            Mp3FrameInfo h0;
            // Exact boundary is the common case and can be accepted immediately.
            if (ParseMp3Header(scan, 0, out h0)) {
                frameOffset = audioStart; first = h0; return true;
            }
            for (int i = 1; i + 4 <= scan.Length; i++) {
                if (scan[i] != 0xFF) continue;
                Mp3FrameInfo h;
                if (!ParseMp3Header(scan, i, out h)) continue;
                long next = (long)i + h.frameLength;
                if (next + 4 <= scan.Length) {
                    Mp3FrameInfo h2;
                    if (ParseMp3Header(scan, (int)next, out h2) && CompatibleMp3(h, h2)) {
                        frameOffset = audioStart + i; first = h; return true;
                    }
                } else {
                    long nextAbs = audioStart + next;
                    if (nextAbs + 4 > len) {
                        frameOffset = audioStart + i; first = h; return true;
                    }
                    byte[] nb = ReadExact(src, nextAbs, 4);
                    Mp3FrameInfo h2;
                    if (nb != null && ParseMp3Header(nb, 0, out h2) && CompatibleMp3(h, h2)) {
                        frameOffset = audioStart + i; first = h; return true;
                    }
                }
            }
            return false;
        }

        static uint DecodeMp3FrameCount(byte[] frame, Mp3FrameInfo h) {
            int crc = h.hasCrc ? 2 : 0;
            int side;
            if (h.version == 1) side = h.channels == 1 ? 17 : 32;
            else side = h.channels == 1 ? 9 : 17;
            int x = 4 + crc + side;
            if (x + 12 <= frame.Length && frame[x] == 'X' && frame[x + 1] == 'i' && frame[x + 2] == 'n' && frame[x + 3] == 'g' ||
                x + 12 <= frame.Length && frame[x] == 'I' && frame[x + 1] == 'n' && frame[x + 2] == 'f' && frame[x + 3] == 'o') {
                uint flags = U32be(frame, x + 4);
                if ((flags & 1) != 0) return U32be(frame, x + 8);
            }
            int vb = 36;
            if (vb + 18 <= frame.Length && frame[vb] == 'V' && frame[vb + 1] == 'B' && frame[vb + 2] == 'R' && frame[vb + 3] == 'I') {
                return U32be(frame, vb + 14);
            }
            return 0;
        }

        static bool ParseMpegAudio(ByteSource src, long audioStart, TagData d) {
            long frameOffset;
            Mp3FrameInfo info;
            if (!LookupMp3Frame(src, audioStart, out frameOffset, out info)) return false;
            d.sampleRate = info.sampleRate;
            d.channels = info.channels;
            d.bitrateKbps = info.bitrateKbps;
            long remaining = src.Length - frameOffset;
            int take = (int)Math.Min((long)info.frameLength, remaining);
            byte[] first = ReadUpTo(src, frameOffset, take);
            uint frames = DecodeMp3FrameCount(first, info);
            if (frames > 0) {
                double ms = (double)frames * info.samplesPerFrame * 1000.0 / info.sampleRate;
                d.durationMs = RoundMs(ms);
                double totalMs = ms;
                if (totalMs > 0 && remaining > 0) {
                    double kbps = (double)remaining * 8.0 / totalMs;
                    if (kbps > 0 && kbps < 100000) d.bitrateKbps = (int)(kbps + 0.5);
                }
            } else {
                long audioBytes = src.Length - frameOffset;
                if (audioBytes >= 128) {
                    byte[] tag = ReadExact(src, src.Length - 128, 3);
                    if (tag != null && tag[0] == 'T' && tag[1] == 'A' && tag[2] == 'G') audioBytes -= 128;
                }
                if (audioBytes > 0) d.durationMs = RoundMs((double)audioBytes * 8.0 / info.bitrateKbps);
            }
            return true;
        }

        static string DecodeLatinTrim(byte[] b, int start, int count) {
            int end = start + count;
            while (end > start && b[end - 1] == 0) end--;
            return Clean(Latin1.GetString(b, start, end - start));
        }

        static bool ParseId3v1(byte[] b, int start, TagData d) {
            if (b == null || start < 0 || start + 128 > b.Length) return false;
            if (b[start] != 'T' || b[start + 1] != 'A' || b[start + 2] != 'G') return false;
            SetIfEmpty(ref d.title, DecodeLatinTrim(b, start + 3, 30));
            SetIfEmpty(ref d.artist, DecodeLatinTrim(b, start + 33, 30));
            SetIfEmpty(ref d.album, DecodeLatinTrim(b, start + 63, 30));
            SetIfEmpty(ref d.date, DecodeLatinTrim(b, start + 93, 4));
            if (d.date.Length > 0) SetDate(d, d.date, true);
            if (b[start + 125] == 0 && b[start + 126] != 0) SetIfEmpty(ref d.track, ((int)b[start + 126]).ToString(CultureInfo.InvariantCulture));
            else SetIfEmpty(ref d.comment, DecodeLatinTrim(b, start + 97, 30));
            int gi = b[start + 127] & 0xFF;
            if (gi != 255) SetIfEmpty(ref d.genre, GenreName(gi));
            return true;
        }

        static void ParseMp3(ByteSource src, TagData d) {
            long len = src.Length;
            long audioPos = 0;
            bool hadV2 = false;
            string v2Name = "";
            if (len >= 10) {
                byte[] h = ReadExact(src, 0, 10);
                int major, revision, flags, tagSize;
                if (h != null && ReadId3Header(h, 0, out major, out revision, out flags, out tagSize)) {
                    hadV2 = true;
                    v2Name = Id3VersionName(major);
                    d.source = v2Name;
                    long footer = (major == 4 && (flags & 0x10) != 0) ? 10 : 0;
                    long core = 10L + tagSize;
                    if (tagSize <= MaxId3TagBytes) {
                        long avail = Math.Min(core, len);
                        if (avail > 10) {
                            byte[] tag = ReadUpTo(src, 0, (int)avail);
                            if (tag.Length >= 10) ParseId3Buffer(tag, 0, 0, d);
                        }
                    }
                    audioPos = core + footer;
                    if (audioPos > len) audioPos = len;
                }
            }
            bool foundAudio = ParseMpegAudio(src, audioPos, d);
            bool hadV1 = false;
            if (len >= 128) {
                byte[] tail = ReadExact(src, len - 128, 128);
                if (tail != null) hadV1 = ParseId3v1(tail, 0, d);
            }
            if (!hadV2) {
                if (hadV1) { d.source = "ID3v1"; d.tagSource = "ID3v1"; }
                else if (foundAudio) { d.source = "MP3"; d.tagSource = "MPEG audio"; }
                else d.source = "MP3";
            } else if (!foundAudio && d.tagSource.Length == 0) d.tagSource = v2Name;
        }

        // ------------------------------------------------------------------ MP4 / M4A atoms

        sealed class Mp4Track {
            public string handler = "";
            public bool hasMdhd;
            public uint timescale;
            public ulong duration;
            public bool hasStsd;
            public int sampleRate;
            public int channels;
            public int bits;
            public string codec = "";
        }

        static bool ReadBox(byte[] b, int pos, int end, out int payload, out int boxEnd, out string type) {
            payload = pos; boxEnd = pos; type = "";
            if (b == null || pos < 0 || end > b.Length || pos + 8 > end) return false;
            uint s32 = U32be(b, pos);
            long size = s32;
            int hdr = 8;
            if (s32 == 1) {
                if (pos + 16 > end) return false;
                ulong s64 = U64be(b, pos + 8);
                if (s64 > (ulong)int.MaxValue) return false;
                size = (long)s64; hdr = 16;
            } else if (s32 == 0) {
                size = end - pos;
            }
            if (size < hdr || size > (long)(end - pos)) return false;
            type = Latin1.GetString(b, pos + 4, 4);
            payload = pos + hdr;
            boxEnd = pos + (int)size;
            return true;
        }

        static bool LooksLikeBoxAt(byte[] b, int pos, int end) {
            int payload, boxEnd; string type;
            if (!ReadBox(b, pos, end, out payload, out boxEnd, out type)) return false;
            if (type.Length != 4) return false;
            for (int i = 0; i < 4; i++) {
                int c = (int)type[i];
                if (!(c >= 0x20 && c <= 0x7E) && c != 0xA9) return false;
            }
            return true;
        }

        static void ParseTimeBox(byte[] b, int payload, int end, out bool valid, out uint timescale, out ulong duration) {
            valid = false; timescale = 0; duration = 0;
            int len = end - payload;
            if (len < 20) return;
            int version = b[payload];
            if (version == 0) {
                if (len < 20) return;
                timescale = U32be(b, payload + 12);
                duration = U32be(b, payload + 16);
                if (duration == 0xFFFFFFFFUL) return;
            } else if (version == 1) {
                if (len < 32) return;
                timescale = U32be(b, payload + 20);
                duration = U64be(b, payload + 24);
                if (duration == ulong.MaxValue) return;
            } else return;
            if (timescale > 0) valid = true;
        }

        static bool IsPcmFourcc(string t) {
            switch (t) {
                case "lpcm": case "sowt": case "twos": case "in24": case "in32":
                case "fl32": case "fl64": case "raw ": case "NONE": case ".lpcm": return true;
            }
            return false;
        }

        static void ParseStsd(byte[] b, int payload, int end, Mp4Track t) {
            if (end - payload < 16) return;
            uint count = U32be(b, payload + 4);
            if (count == 0) return;
            int ep, entryEnd; string format;
            if (!ReadBox(b, payload + 8, end, out ep, out entryEnd, out format)) return;
            if (entryEnd - ep < 28) return;
            int version = (int)U16be(b, ep + 8);
            int channels = (int)U16be(b, ep + 16);
            int sampleSize = (int)U16be(b, ep + 18);
            uint fixedRate = U32be(b, ep + 24);
            int rate = (int)(fixedRate >> 16);
            if (version == 2 && entryEnd - ep >= 44) {
                // QuickTime SoundDescriptionV2 carries a 64-bit float rate and a separate channel count.
                int off = ep + 32; // 4-byte sizeOfStructOnly follows the version-0 fields
                byte[] db = new byte[8];
                Buffer.BlockCopy(b, off, db, 0, 8);
                byte[] rev = new byte[8];
                for (int i = 0; i < 8; i++) rev[i] = db[7 - i];
                double d = BitConverter.ToDouble(rev, 0);
                int ch2 = (int)U32be(b, off + 8);
                if (!double.IsNaN(d) && !double.IsInfinity(d) && d > 0 && d <= 1000000) rate = (int)(d + 0.5);
                if (ch2 > 0 && ch2 <= 64) channels = ch2;
            }
            if (channels > 0 && channels <= 64) t.channels = channels;
            if (rate > 0 && rate <= 2000000) t.sampleRate = rate;
            if (sampleSize > 0 && IsPcmFourcc(format)) t.bits = sampleSize;
            t.codec = format.Trim().Trim('\0');
            t.hasStsd = true;
        }

        static void ParseTrakSub(byte[] b, int start, int end, Mp4Track t, int depth) {
            int p = start;
            int guard = 0;
            while (p + 8 <= end && guard++ < 200000) {
                int payload, boxEnd; string type;
                if (!ReadBox(b, p, end, out payload, out boxEnd, out type)) break;
                if (type == "mdia" || type == "minf" || type == "stbl") {
                    if (depth < 8) ParseTrakSub(b, payload, boxEnd, t, depth + 1);
                } else if (type == "mdhd") {
                    bool valid; uint ts; ulong dur;
                    ParseTimeBox(b, payload, boxEnd, out valid, out ts, out dur);
                    if (valid) { t.hasMdhd = true; t.timescale = ts; t.duration = dur; }
                } else if (type == "hdlr") {
                    if (boxEnd - payload >= 12) t.handler = Latin1.GetString(b, payload + 8, 4);
                } else if (type == "stsd") {
                    ParseStsd(b, payload, boxEnd, t);
                }
                p = boxEnd;
            }
        }

        static string DecodeMp4Text(byte[] b, int start, int len, uint dataType) {
            if (len <= 0) return "";
            uint t = dataType & 0x00FFFFFF;
            if (t == 2) return Clean(Encoding.BigEndianUnicode.GetString(b, start, len));
            if (len >= 2 && (b[start] & 0xFF) == 0xFF && (b[start + 1] & 0xFF) == 0xFE) return Clean(Encoding.Unicode.GetString(b, start + 2, len - 2));
            if (len >= 2 && (b[start] & 0xFF) == 0xFE && (b[start + 1] & 0xFF) == 0xFF) return Clean(Encoding.BigEndianUnicode.GetString(b, start + 2, len - 2));
            try { return Clean(Utf8Strict.GetString(b, start, len)); }
            catch { return Clean(DecodeLegacy(b, start, len)); }
        }

        static string FormatPairNumber(byte[] b, int start, int len) {
            if (len < 4) return "";
            int n = (int)U16be(b, start + 2);
            int total = len >= 6 ? (int)U16be(b, start + 4) : 0;
            if (n <= 0) return "";
            if (total > 0) return n.ToString(CultureInfo.InvariantCulture) + "/" + total.ToString(CultureInfo.InvariantCulture);
            return n.ToString(CultureInfo.InvariantCulture);
        }

        static void HandleIlstData(string key, uint dtype, byte[] b, int valStart, int valLen, long absoluteOffset, TagData d) {
            if (valLen <= 0) return;
            switch (key) {
                case "\u00A9nam": SetIfEmpty(ref d.title, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "\u00A9ART": AppendArtist(d, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "aART": SetIfEmpty(ref d.albumArtist, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "\u00A9alb": SetIfEmpty(ref d.album, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "\u00A9day": if (d.date.Length == 0) SetDate(d, DecodeMp4Text(b, valStart, valLen, dtype), true); break;
                case "\u00A9gen": SetIfEmpty(ref d.genre, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "gnre": {
                    if (d.genre.Length == 0 && valLen >= 2) {
                        int id = (int)U16be(b, valStart);
                        string g = GenreName(id - 1);
                        if (g.Length > 0) d.genre = g;
                    }
                    break;
                }
                case "trkn": SetIfEmpty(ref d.track, FormatPairNumber(b, valStart, valLen)); break;
                case "disk": SetIfEmpty(ref d.disc, FormatPairNumber(b, valStart, valLen)); break;
                case "\u00A9cmt": SetIfEmpty(ref d.comment, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "\u00A9lyr": SetIfEmpty(ref d.lyrics, DecodeMp4Text(b, valStart, valLen, dtype)); break;
                case "covr": {
                    if (valLen <= MaxCoverBytes) {
                        byte[] img = new byte[valLen];
                        Buffer.BlockCopy(b, valStart, img, 0, valLen);
                        uint dt = dtype & 0x00FFFFFF;
                        string mime = dt == 13 ? "image/jpeg" : (dt == 14 ? "image/png" : (dt == 27 ? "image/bmp" : ""));
                        OfferCover(d, img, mime, 0, 0, 0, absoluteOffset, 2);
                    }
                    break;
                }
            }
        }

        static void ParseIlst(byte[] b, int start, int end, long fileBase, TagData d) {
            int p = start;
            int guard = 0;
            while (p + 8 <= end && guard++ < 200000) {
                int itemPayload, itemEnd; string key;
                if (!ReadBox(b, p, end, out itemPayload, out itemEnd, out key)) break;
                int q = itemPayload;
                int g2 = 0;
                while (q + 8 <= itemEnd && g2++ < 10000) {
                    int dp, dEnd; string dtypeName;
                    if (!ReadBox(b, q, itemEnd, out dp, out dEnd, out dtypeName)) break;
                    if (dtypeName == "data" && dEnd - dp >= 8) {
                        uint dtype = U32be(b, dp);
                        int vs = dp + 8;
                        int vl = dEnd - vs;
                        HandleIlstData(key, dtype, b, vs, vl, fileBase + vs, d);
                    }
                    q = dEnd;
                }
                p = itemEnd;
            }
        }

        static void ParseMeta(byte[] b, int payload, int end, long fileBase, TagData d) {
            int p = payload;
            if (LooksLikeBoxAt(b, payload + 4, end)) p = payload + 4;
            else if (LooksLikeBoxAt(b, payload, end)) p = payload;
            else p = payload + 4;
            int guard = 0;
            while (p + 8 <= end && guard++ < 200000) {
                int cp, cEnd; string type;
                if (!ReadBox(b, p, end, out cp, out cEnd, out type)) break;
                if (type == "ilst") ParseIlst(b, cp, cEnd, fileBase, d);
                p = cEnd;
            }
        }

        static void ParseUdta(byte[] b, int start, int end, long fileBase, TagData d) {
            int p = start;
            int guard = 0;
            while (p + 8 <= end && guard++ < 200000) {
                int cp, cEnd; string type;
                if (!ReadBox(b, p, end, out cp, out cEnd, out type)) break;
                if (type == "meta") ParseMeta(b, cp, cEnd, fileBase, d);
                else if (type == "ilst") ParseIlst(b, cp, cEnd, fileBase, d);
                p = cEnd;
            }
        }

        static void ParseMoov(byte[] b, long fileBase, TagData d) {
            int end = b.Length;
            int p = 0;
            List<Mp4Track> tracks = new List<Mp4Track>();
            bool mvhdValid = false; uint mvhdTs = 0; ulong mvhdDur = 0;
            int guard = 0;
            while (p + 8 <= end && guard++ < 200000) {
                int payload, boxEnd; string type;
                if (!ReadBox(b, p, end, out payload, out boxEnd, out type)) break;
                if (type == "trak") {
                    Mp4Track t = new Mp4Track();
                    ParseTrakSub(b, payload, boxEnd, t, 0);
                    tracks.Add(t);
                } else if (type == "udta") {
                    ParseUdta(b, payload, boxEnd, fileBase, d);
                } else if (type == "meta") {
                    ParseMeta(b, payload, boxEnd, fileBase, d);
                } else if (type == "mvhd") {
                    bool valid; uint ts; ulong dur;
                    ParseTimeBox(b, payload, boxEnd, out valid, out ts, out dur);
                    if (valid) { mvhdValid = true; mvhdTs = ts; mvhdDur = dur; }
                }
                p = boxEnd;
            }
            Mp4Track best = null;
            for (int i = 0; i < tracks.Count; i++) {
                Mp4Track t = tracks[i];
                if (t.handler == "soun" && (t.hasMdhd || t.hasStsd)) { best = t; break; }
            }
            if (best == null) {
                for (int i = 0; i < tracks.Count; i++) {
                    Mp4Track t = tracks[i];
                    if ((t.hasMdhd || t.hasStsd) && t.handler != "vide") { best = t; break; }
                }
            }
            if (best != null) {
                if (best.sampleRate > 0) d.sampleRate = best.sampleRate;
                if (best.channels > 0) d.channels = best.channels;
                if (best.bits > 0) d.bits = best.bits;
                if (best.codec.Length > 0) d.codec = best.codec;
                if (best.hasMdhd && best.timescale > 0 && best.duration > 0) d.durationMs = RoundMs(best.duration, (int)Math.Min((uint)int.MaxValue, best.timescale));
            }
            if (d.durationMs == 0 && mvhdValid && mvhdDur > 0) d.durationMs = RoundMs(mvhdDur, (int)Math.Min((uint)int.MaxValue, mvhdTs));
        }

        static void ParseMp4(ByteSource src, TagData d) {
            long len = src.Length;
            long pos = 0;
            int guard = 0;
            bool readAny = false;
            while (pos + 8 <= len && guard++ < 100000) {
                byte[] h = ReadExact(src, pos, (int)Math.Min(16L, len - pos));
                if (h == null || h.Length < 8) break;
                uint s32 = U32be(h, 0);
                ulong size = s32;
                int hdr = 8;
                if (s32 == 1) {
                    if (h.Length < 16) break;
                    size = U64be(h, 8); hdr = 16;
                    if (size < 16) break;
                } else if (s32 == 0) {
                    size = (ulong)(len - pos);
                } else if (s32 < 8) break;
                if (size > (ulong)(len - pos)) break;
                string type = Latin1.GetString(h, 4, 4);
                bool isMoov = type == "moov";
                if (isMoov) {
                    ulong ps = size - (ulong)hdr;
                    if (ps > 0 && ps <= (ulong)MaxMoovBytes) {
                        byte[] moov = ReadExact(src, pos + hdr, (int)ps);
                        if (moov != null) { ParseMoov(moov, pos + hdr, d); readAny = true; }
                    }
                }
                if (size == 0) break;
                pos += (long)size;
            }
            if (readAny && d.tagSource.Length == 0) d.tagSource = d.coverBytes != null || d.title.Length > 0 ? "iTunes ilst" : "";
        }

        // ------------------------------------------------------------------ Ogg Vorbis / Opus

        static bool LooksLikeOggIdent(byte[] p, out bool isOpus) {
            isOpus = false;
            if (p == null) return false;
            if (p.Length >= 8 && p[0] == 'O' && p[1] == 'p' && p[2] == 'u' && p[3] == 's' && p[4] == 'H' && p[5] == 'e' && p[6] == 'a' && p[7] == 'd') { isOpus = true; return true; }
            if (p.Length >= 7 && p[0] == 1 && p[1] == 'v' && p[2] == 'o' && p[3] == 'r' && p[4] == 'b' && p[5] == 'i' && p[6] == 's') return true;
            return false;
        }

        static void ParseOggIdent(byte[] packet, TagData d, ref bool isOpus, ref bool isVorbis) {
            if (packet == null) return;
            if (packet.Length >= 19 && packet[0] == 'O' && packet[1] == 'p' && packet[2] == 'u' && packet[3] == 's' && packet[4] == 'H' && packet[5] == 'e' && packet[6] == 'a' && packet[7] == 'd') {
                isOpus = true; isVorbis = false;
                int ch = packet[9] & 0xFF;
                if (ch > 0) d.channels = ch;
                d.sampleRate = 48000; // Ogg Opus granule positions and decoded samples are always 48 kHz
                d.codec = "Opus";
                d.source = "Ogg Opus";
                d.tagSource = "OpusTags";
            } else if (packet.Length >= 16 && packet[0] == 1 && packet[1] == 'v' && packet[2] == 'o' && packet[3] == 'r' && packet[4] == 'b' && packet[5] == 'i' && packet[6] == 's') {
                isVorbis = true; isOpus = false;
                int ch = packet[11] & 0xFF;
                uint rate = U32le(packet, 12);
                if (ch > 0) d.channels = ch;
                if (rate > 0 && rate <= 2000000) d.sampleRate = (int)rate;
                d.codec = "Vorbis";
                d.source = "Ogg Vorbis";
                d.tagSource = "Vorbis Comment";
            }
        }

        static void ParseOggComment(byte[] packet, bool opus, TagData d) {
            if (packet == null) return;
            if (opus) {
                if (packet.Length >= 8 && packet[0] == 'O' && packet[1] == 'p' && packet[2] == 'u' && packet[3] == 's' && packet[4] == 'T' && packet[5] == 'a' && packet[6] == 'g' && packet[7] == 's')
                    ParseVorbisComments(packet, 8, packet.Length, d);
            } else {
                if (packet.Length >= 7 && packet[0] == 3 && packet[1] == 'v' && packet[2] == 'o' && packet[3] == 'r' && packet[4] == 'b' && packet[5] == 'i' && packet[6] == 's')
                    ParseVorbisComments(packet, 7, packet.Length, d);
            }
        }

        static bool FindOggLastGranuleSequential(ByteSource src, long len, uint serial, out ulong granule) {
            granule = 0; bool found = false;
            long pos = 0; int pages = 0;
            while (pos + 27 <= len && pages++ < 2000000) {
                byte[] ph = ReadExact(src, pos, 27);
                if (ph == null || ph[0] != 'O' || ph[1] != 'g' || ph[2] != 'g' || ph[3] != 'S' || ph[4] != 0) break;
                int nsegs = ph[26] & 0xFF;
                if (pos + 27 + nsegs > len) break;
                byte[] seg = ReadExact(src, pos + 27, nsegs);
                if (seg == null) break;
                long body = 0;
                for (int i = 0; i < nsegs; i++) body += seg[i] & 0xFF;
                long next = pos + 27 + nsegs + body;
                if (next > len) break;
                if (U32le(ph, 14) == serial) {
                    ulong g = U64le(ph, 6);
                    if (g != ulong.MaxValue) { granule = g; found = true; }
                }
                pos = next;
            }
            return found;
        }

        static bool FindOggFirstGranuleForward(ByteSource src, long len, uint serial, out ulong granule) {
            granule = 0; bool found = false;
            long pos = 0; int pages = 0;
            while (pos + 27 <= len && pages++ < 2000000) {
                byte[] ph = ReadExact(src, pos, 27);
                if (ph == null || ph[0] != 'O' || ph[1] != 'g' || ph[2] != 'g' || ph[3] != 'S' || ph[4] != 0) break;
                int nsegs = ph[26] & 0xFF;
                if (pos + 27 + nsegs > len) break;
                byte[] seg = ReadExact(src, pos + 27, nsegs);
                if (seg == null) break;
                long body = 0;
                for (int i = 0; i < nsegs; i++) body += seg[i] & 0xFF;
                long next = pos + 27 + nsegs + body;
                if (next > len) break;
                if (U32le(ph, 14) == serial) {
                    ulong g = U64le(ph, 6);
                    if (g != ulong.MaxValue) { granule = g; return true; }
                }
                pos = next;
            }
            return found;
        }

        static bool FindOggLastGranule(ByteSource src, long len, uint serial, out ulong granule) {
            granule = 0;
            int tailLen = (int)Math.Min(len, 262144L);
            if (tailLen >= 27) {
                byte[] tail = ReadExact(src, len - tailLen, tailLen);
                if (tail != null) {
                    for (int i = tailLen - 27; i >= 0; i--) {
                        if (tail[i] != 'O' || tail[i + 1] != 'g' || tail[i + 2] != 'g' || tail[i + 3] != 'S' || tail[i + 4] != 0) continue;
                        int nsegs = tail[i + 26] & 0xFF;
                        if (i + 27 + nsegs > tailLen) continue;
                        if (U32le(tail, i + 14) != serial) continue;
                        int body = 0;
                        for (int j = 0; j < nsegs; j++) body += tail[i + 27 + j] & 0xFF;
                        if (i + 27 + nsegs + body > tailLen) continue;
                        ulong g = U64le(tail, i + 6);
                        if (g == ulong.MaxValue) continue;
                        granule = g; return true;
                    }
                }
            }
            return FindOggLastGranuleSequential(src, len, serial, out granule);
        }

        static void ParseOgg(ByteSource src, TagData d) {
            long len = src.Length;
            long pos = 0;
            int pages = 0;
            bool selected = false;
            uint serial = 0;
            bool isOpus = false, isVorbis = false;
            bool firstSeen = false;
            ulong firstGranule = 0;
            bool commentDone = false;
            MemoryStream packet = new MemoryStream();
            bool overflow = false;
            int packetIndex = 0;
            while (pos + 27 <= len && pages < 20000) {
                byte[] ph = ReadExact(src, pos, 27);
                if (ph == null || ph[0] != 'O' || ph[1] != 'g' || ph[2] != 'g' || ph[3] != 'S' || ph[4] != 0) break;
                ulong pageGranule = U64le(ph, 6);
                uint pageSerial = U32le(ph, 14);
                int nsegs = ph[26] & 0xFF;
                long segStart = pos + 27;
                if (segStart + nsegs > len) break;
                byte[] seg = ReadExact(src, segStart, nsegs);
                if (seg == null) break;
                int bodyLen = 0;
                for (int i = 0; i < nsegs; i++) bodyLen += seg[i] & 0xFF;
                long bodyStart = segStart + nsegs;
                long next = bodyStart + bodyLen;
                if (next > len) break;
                if (!selected) {
                    if (nsegs == 0 || bodyLen < 7) { pos = next; pages++; continue; }
                    byte[] pre = ReadExact(src, bodyStart, Math.Min(bodyLen, 8));
                    bool op;
                    if (!LooksLikeOggIdent(pre, out op)) { pos = next; pages++; continue; }
                    selected = true; serial = pageSerial; isOpus = op;
                }
                if (pageSerial == serial) {
                    if (!firstSeen && pageGranule != ulong.MaxValue) { firstGranule = pageGranule; firstSeen = true; }
                    byte[] body = bodyLen > 0 ? ReadExact(src, bodyStart, bodyLen) : new byte[0];
                    if (body == null) break;
                    int bo = 0;
                    for (int i = 0; i < nsegs; i++) {
                        int lace = seg[i] & 0xFF;
                        if (!overflow) {
                            if ((long)packet.Length + lace > MaxVorbisPacketBytes) overflow = true;
                            else if (lace > 0) packet.Write(body, bo, lace);
                        }
                        bo += lace;
                        if (lace < 255) {
                            byte[] completed = overflow ? null : packet.ToArray();
                            packet.SetLength(0);
                            overflow = false;
                            if (packetIndex == 0) {
                                ParseOggIdent(completed, d, ref isOpus, ref isVorbis);
                            } else if (packetIndex == 1) {
                                ParseOggComment(completed, isOpus, d);
                                commentDone = true;
                            }
                            packetIndex++;
                            if (packetIndex > 1) break;
                        }
                    }
                    if (packetIndex > 1) break;
                }
                pos = next;
                pages++;
            }
            try { packet.Dispose(); } catch { }
            if (!selected) return;
            if (!firstSeen) FindOggFirstGranuleForward(src, len, serial, out firstGranule);
            ulong lastGranule;
            if (!FindOggLastGranule(src, len, serial, out lastGranule)) return;
            if (firstSeen && lastGranule < firstGranule) return;
            if (d.sampleRate > 0) {
                ulong diff = firstSeen ? lastGranule - firstGranule : lastGranule;
                d.durationMs = RoundMs(diff, d.sampleRate);
            }
            if (!commentDone && d.tagSource.Length == 0) d.tagSource = isOpus ? "OpusTags" : "Vorbis Comment";
        }

        // ------------------------------------------------------------------ WAV / RIFF

        static string DecodeRiffInfoValue(byte[] b, int start, int count) {
            if (count <= 0) return "";
            if (count >= 3 && b[start] == 0xEF && b[start + 1] == 0xBB && b[start + 2] == 0xBF) {
                try { return Clean(Utf8Strict.GetString(b, start + 3, count - 3)); } catch { }
            }
            if (count >= 2 && b[start] == 0xFF && b[start + 1] == 0xFE) {
                return Clean(Encoding.Unicode.GetString(b, start + 2, (count - 2) & ~1));
            }
            if (count >= 2 && b[start] == 0xFE && b[start + 1] == 0xFF) {
                return Clean(Encoding.BigEndianUnicode.GetString(b, start + 2, (count - 2) & ~1));
            }
            int end = start + count;
            while (end > start && b[end - 1] == 0) end--;
            if (end <= start) return "";
            try { return Clean(Utf8Strict.GetString(b, start, end - start)); }
            catch { return Clean(DecodeLegacy(b, start, end - start)); }
        }

        static void ParseRiffInfo(byte[] b, int start, int end, TagData d) {
            int p = start;
            int guard = 0;
            while (p + 8 <= end && guard++ < 100000) {
                string id = Latin1.GetString(b, p, 4);
                uint size = U32le(b, p + 4);
                p += 8;
                if ((ulong)size > (ulong)(end - p)) break;
                int sz = (int)size;
                string val = DecodeRiffInfoValue(b, p, sz);
                switch (id) {
                    case "INAM": SetIfEmpty(ref d.title, val); break;
                    case "IART": AppendArtist(d, val); break;
                    case "IPRD": case "IALB": SetIfEmpty(ref d.album, val); break;
                    case "ITRK": case "IPRT": case "TRCK": SetIfEmpty(ref d.track, val); break;
                    case "ICRD": case "IYER": if (d.date.Length == 0) SetDate(d, val, true); break;
                    case "IGNR": SetIfEmpty(ref d.genre, val); break;
                    case "ICMT": SetIfEmpty(ref d.comment, val); break;
                }
                p += sz + (int)(size & 1U);
            }
        }

        static void MergeTagOverwrite(TagData dst, TagData src) {
            if (!string.IsNullOrEmpty(src.title)) dst.title = src.title;
            if (!string.IsNullOrEmpty(src.artist)) dst.artist = src.artist;
            if (!string.IsNullOrEmpty(src.album)) dst.album = src.album;
            if (!string.IsNullOrEmpty(src.track)) dst.track = src.track;
            if (!string.IsNullOrEmpty(src.disc)) dst.disc = src.disc;
            if (!string.IsNullOrEmpty(src.date)) { dst.date = src.date; dst.year = src.year; }
            if (!string.IsNullOrEmpty(src.genre)) dst.genre = src.genre;
            if (!string.IsNullOrEmpty(src.albumArtist)) dst.albumArtist = src.albumArtist;
            if (!string.IsNullOrEmpty(src.comment)) dst.comment = src.comment;
            if (!string.IsNullOrEmpty(src.lyrics)) dst.lyrics = src.lyrics;
            if (src.coverBytes != null) {
                bool newFront = src.coverType == 3;
                bool oldFront = dst.coverBytes != null && dst.coverType == 3;
                if (dst.coverBytes == null || (newFront && !oldFront)) {
                    dst.coverBytes = src.coverBytes;
                    dst.coverMime = src.coverMime;
                    dst.coverType = src.coverType;
                    dst.coverWidth = src.coverWidth;
                    dst.coverHeight = src.coverHeight;
                    dst.coverLength = src.coverLength;
                    dst.coverOffset = src.coverOffset;
                    dst.coverRank = src.coverRank;
                }
            }
        }

        static void ParseWav(ByteSource src, TagData d) {
            long len = src.Length;
            if (len < 12) return;
            byte[] bh = ReadExact(src, 0, 12);
            if (bh == null) return;
            long riffSize = U32le(bh, 4);
            long riffEnd = 8 + riffSize;
            if (riffEnd < 12 || riffEnd > len) riffEnd = len;
            long pos = 12;
            int guard = 0;
            bool haveFmt = false;
            long dataSize = -1;
            long factSamples = 0;
            long avgBytesPerSec = 0;
            long blockAlign = 0;
            bool haveInfo = false;
            bool haveId3 = false;
            string id3Label = "";
            while (pos + 8 <= riffEnd && guard++ < 100000) {
                byte[] ch = ReadExact(src, pos, 8);
                if (ch == null) break;
                string id = Latin1.GetString(ch, 0, 4);
                uint usz = U32le(ch, 4);
                long payload = pos + 8;
                long chunkEnd = payload + (long)usz;
                if (id == "fmt ") {
                    int take = (int)Math.Min((long)usz, 64L);
                    take = (int)Math.Min((long)take, len - payload);
                    if (take >= 16) {
                        byte[] f = ReadExact(src, payload, take);
                        if (f != null) {
                            haveFmt = true;
                            int tag = (int)U16le(f, 0);
                            int chn = (int)U16le(f, 2);
                            uint sr = U32le(f, 4);
                            avgBytesPerSec = U32le(f, 8);
                            blockAlign = U16le(f, 12);
                            int bps = (int)U16le(f, 14);
                            if (sr > 0 && sr <= 2000000) d.sampleRate = (int)sr;
                            if (chn > 0 && chn <= 64) d.channels = chn;
                            if (bps > 0 && bps <= 64) d.bits = bps;
                            if (tag == 0xFFFE && f.Length >= 40) {
                                int validBits = (int)U16le(f, 18);
                                int sub = (int)U16le(f, 24);
                                if (sub == 1) d.codec = "PCM";
                                else if (sub == 3) d.codec = "IEEE Float";
                                else d.codec = "WAVE/0x" + sub.ToString("X4", CultureInfo.InvariantCulture);
                                if (validBits > 0 && validBits <= bps) { /* container bits stay in bits; valid value is intentionally not mixed in */ }
                            } else if (tag == 1) d.codec = "PCM";
                            else if (tag == 3) d.codec = "IEEE Float";
                            else if (tag == 6) d.codec = "A-law";
                            else if (tag == 7) d.codec = "mu-law";
                            else if (tag == 0x55) d.codec = "MP3";
                            else if (tag == 0xFF) d.codec = "AAC";
                            else d.codec = "WAVE/0x" + tag.ToString("X4", CultureInfo.InvariantCulture);
                        }
                    }
                } else if (id == "data") {
                    if (dataSize < 0) {
                        long avail = Math.Max(0, len - payload);
                        dataSize = Math.Min((long)usz, avail);
                    }
                } else if (id == "fact") {
                    if (usz >= 4 && payload + 4 <= len) {
                        byte[] f = ReadExact(src, payload, 4);
                        if (f != null) factSamples = U32le(f, 0);
                    }
                } else if (id == "LIST") {
                    if (usz >= 4 && usz <= (uint)MaxListChunkBytes && chunkEnd <= len) {
                        byte[] lb = ReadExact(src, payload, (int)usz);
                        if (lb != null && lb.Length >= 4 && lb[0] == 'I' && lb[1] == 'N' && lb[2] == 'F' && lb[3] == 'O') {
                            ParseRiffInfo(lb, 4, lb.Length, d);
                            haveInfo = true;
                        }
                    }
                } else if (string.Equals(id, "id3 ", StringComparison.OrdinalIgnoreCase)) {
                    if (usz >= 10 && usz <= (uint)(MaxId3TagBytes + 64) && chunkEnd <= len) {
                        byte[] ib = ReadExact(src, payload, (int)usz);
                        if (ib != null && ib.Length >= 10 && ib[0] == 'I' && ib[1] == 'D' && ib[2] == '3') {
                            TagData tmp = new TagData();
                            ParseId3Buffer(ib, 0, payload, tmp);
                            if (tmp.tagSource.Length > 0) { id3Label = tmp.tagSource; haveId3 = true; }
                            MergeTagOverwrite(d, tmp);
                        }
                    }
                }
                long next = chunkEnd + (long)(usz & 1U);
                if (next <= pos) break;
                pos = next;
            }
            if (haveFmt && dataSize >= 0) {
                if (avgBytesPerSec > 0) d.durationMs = RoundMs((double)dataSize * 1000.0 / (double)avgBytesPerSec);
                else if (factSamples > 0 && d.sampleRate > 0) d.durationMs = RoundMs((double)factSamples * 1000.0 / (double)d.sampleRate);
                else if (blockAlign > 0 && d.sampleRate > 0) d.durationMs = RoundMs((double)(dataSize / blockAlign) * 1000.0 / (double)d.sampleRate);
            }
            if (haveInfo && haveId3) d.tagSource = "RIFF INFO + " + id3Label;
            else if (haveId3) d.tagSource = id3Label;
            else if (haveInfo) d.tagSource = "RIFF INFO";
        }
    }
}
