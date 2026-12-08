using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

namespace CatCabin
{
    internal static class CabinStore
    {
        public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"CatCabin");
        public const string FileName = "records.json";
        public const int MaxSize = 24 * 1024 * 1024;
        private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
        public static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = MaxSize, RecursionLimit = 64 };

        public static Dictionary<string,object> Map(object value)
        {
            return value as Dictionary<string,object> ?? new Dictionary<string,object>();
        }
        public static object Get(Dictionary<string,object> doc, string key)
        {
            object value;
            return doc.TryGetValue(key, out value) ? value : null;
        }
        public static string Text(Dictionary<string,object> doc, string key)
        {
            return Get(doc,key) as string ?? "";
        }
        public static bool Flag(Dictionary<string,object> doc, string key)
        {
            return Equals(Get(doc,key),true);
        }
        public static double Number(Dictionary<string,object> doc,string key,double minimum,double maximum,double fallback)
        {
            double value;
            return Double.TryParse(Convert.ToString(Get(doc,key),CultureInfo.InvariantCulture),NumberStyles.Float,CultureInfo.InvariantCulture,out value) &&
                !Double.IsNaN(value) && !Double.IsInfinity(value) ? Math.Max(minimum,Math.Min(maximum,value)) : fallback;
        }
        private static Dictionary<string,object> CheckDocument(Dictionary<string,object> document)
        {
            if (document == null || !Equals(Get(document,"version"),1)) throw new InvalidDataException("这个文件不是小屋的版本 1 备份。");
            return document;
        }
        public static Dictionary<string,object> Read(string path)
        {
            try
            {
                using (var stream = File.OpenRead(path))
                using (var reader = new StreamReader(stream,Utf8))
                {
                    if (stream.Length > MaxSize) throw new InvalidDataException("备份文件超过 24 MB。");
                    return CheckDocument(Json.DeserializeObject(reader.ReadToEnd()) as Dictionary<string,object>);
                }
            }
            catch (FileNotFoundException) { return null; }
            catch (DirectoryNotFoundException) { return null; }
        }
        public static Dictionary<string,object> LoadActive(string path, out bool recovered)
        {
            recovered = false;
            var active = ReadForRecovery(path);
            if (active != null) return active;
            var previous = ReadForRecovery(path + ".previous");
            if (previous == null)
            {
                // Surface the original parse error if a file exists and neither copy can be loaded.
                return Read(path) ?? Read(path + ".previous");
            }
            if (File.Exists(path)) File.Move(path,path + ".unreadable-" + Stamp());
            Write(path,previous);
            recovered = true;
            return previous;
        }
        private static Dictionary<string,object> ReadForRecovery(string path)
        {
            try { return Read(path); }
            catch (InvalidDataException) { return null; }
            catch (ArgumentException) { return null; }
            catch (InvalidOperationException) { return null; }
        }
        private static string Stamp()
        {
            return DateTime.Now.ToString("yyyyMMdd-HHmmss",CultureInfo.InvariantCulture) + "-" + Guid.NewGuid().ToString("N").Substring(0,8);
        }
        private static byte[] Encode(Dictionary<string,object> document)
        {
            var bytes = Utf8.GetBytes(Json.Serialize(CheckDocument(document)));
            if (bytes.Length > MaxSize) throw new InvalidDataException("本机记录超过 24 MB。");
            return bytes;
        }
        private static void Publish(string path, string previous, Action<FileStream> transfer)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            var temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                using (var file = new FileStream(temporary,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                {
                    transfer(file);
                    file.Flush(true);
                }
                if (File.Exists(path)) File.Replace(temporary,path,previous,true);
                else File.Move(temporary,path);
            }
            finally { if (File.Exists(temporary)) File.Delete(temporary); }
        }
        public static void Write(string path, Dictionary<string,object> document)
        {
            var bytes = Encode(document);
            Publish(path,path + ".previous",file => file.Write(bytes,0,bytes.Length));
        }
        public static void Export(string path, Dictionary<string,object> document)
        {
            var bytes = Encode(document);
            Publish(path,null,file => file.Write(bytes,0,bytes.Length));
            using (var written = File.OpenRead(path))
            {
                if (written.Length != bytes.Length) throw new IOException("备份复读时发现文件大小不一致。");
                foreach (var value in bytes)
                    if (written.ReadByte() != value) throw new IOException("备份复读时发现文件内容不一致。");
            }
        }
        public static Dictionary<string,object> Restore(string path, string backup)
        {
            var next = Read(backup);
            if (next == null) throw new IOException("所选备份已不存在，请重新选择。");
            bool recovered;
            var active = LoadActive(path,out recovered);
            if (active != null) Export(Path.Combine(Path.GetDirectoryName(path),"恢复前-" + Stamp() + ".json"),active);
            Write(path,next);
            return next;
        }
        public static void SnapshotBeforeInstall(string profile)
        {
            var active = Path.Combine(profile,FileName);
            var target = Path.Combine(profile,"backups","升级前-" + Stamp());
            // Preserve the original bytes, including the fallback, even when installing over another format version.
            foreach (var suffix in new[] { "", ".previous" })
            {
                var source = active + suffix;
                if (!File.Exists(source)) continue;
                var copy = target + (suffix.Length == 0 ? ".json" : "-上次保存.json");
                using (var existing = File.OpenRead(source)) Publish(copy,null,existing.CopyTo);
            }
        }
    }
}
