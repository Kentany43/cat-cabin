using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using CatCabin;
using Microsoft.Win32;

[assembly:AssemblyTitle("大猫大猫教教教 Windows 安装程序")]
[assembly:AssemblyVersion("1.5.1.0")]

internal static class Setup
{
    private const string Name = "大猫大猫教教教";
    private const string Version = "1.5.1";
    private const string AppExe = "CatCabin.exe";
    private const string SetupExe = "CatCabin-Setup.exe";
    private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\CatCabin";
    private static readonly string InstallRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","CatCabin");
    private static readonly string StartLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),Name + ".lnk");
    private static string Executable { get { return Assembly.GetExecutingAssembly().Location; } }

    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Length == 2 && args[0] == "--verify-payload")
        {
            try
            {
                var target = Path.GetFullPath(args[1]);
                if (Directory.Exists(target) && Directory.GetFileSystemEntries(target).Length != 0) return 3;
                Extract(target);
                return 0;
            }
            catch { return 4; }
        }
        try
        {
            if (args.Length > 0 && args[0] == "--uninstall")
            {
                if (MessageBox.Show("移除小屋程序？个人记录会留在你的 Windows 账户下。", Name, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 0;
                RequireClosed();
                var helper = Path.Combine(Path.GetTempPath(),"CatCabinRemove-" + Guid.NewGuid().ToString("N") + ".exe");
                CopySetup(helper);
                Process.Start(new ProcessStartInfo(helper,"--remove " + Process.GetCurrentProcess().Id) { UseShellExecute=false });
                return 0;
            }
            if (args.Length == 2 && args[0] == "--remove")
            {
                int pid;
                if (Int32.TryParse(args[1],out pid))
                {
                    try { using (var parent=Process.GetProcessById(pid)) { if (!parent.WaitForExit(10000)) throw new IOException("卸载程序还在使用小屋文件。"); } }
                    catch (ArgumentException) {}
                }
                RequireClosed();
                if (Directory.Exists(InstallRoot)) DeleteProgramFolder(InstallRoot);
                if (File.Exists(StartLink)) File.Delete(StartLink);
                Registry.CurrentUser.DeleteSubKeyTree(UninstallKey,false);
                MessageBox.Show("已移除程序。个人记录已保留。",Name);
                return 0;
            }
            if (MessageBox.Show("安装大猫大猫教教教？\n安装在当前 Windows 账户下，并添加开始菜单入口。",Name,MessageBoxButtons.OKCancel,MessageBoxIcon.Question) != DialogResult.OK) return 0;
            RequireClosed();
            Install();
            if (MessageBox.Show("安装完成。现在打开小屋吗？",Name,MessageBoxButtons.YesNo,MessageBoxIcon.Information) == DialogResult.Yes)
                Process.Start(new ProcessStartInfo(Path.Combine(InstallRoot,AppExe)) { WorkingDirectory=InstallRoot });
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message,Name,MessageBoxButtons.OK,MessageBoxIcon.Information);
            return 1;
        }
    }

    private static void CopySetup(string target)
    {
        File.Copy(Executable,target);
        ClearReadOnly(target);
    }

    private static void ClearReadOnly(string path)
    {
        var attributes = File.GetAttributes(path);
        if ((attributes & FileAttributes.ReadOnly) != 0)
            File.SetAttributes(path,attributes & ~FileAttributes.ReadOnly);
    }

    private static void DeleteProgramFolder(string path)
    {
        var setup = Path.Combine(path,SetupExe);
        if (File.Exists(setup)) ClearReadOnly(setup);
        Directory.Delete(path,true);
    }

    private static void RequireClosed()
    {
        Mutex gate;
        if (!Mutex.TryOpenExisting("CatCabin.Window.current", out gate)) return;
        using (gate) { throw new InvalidOperationException("先关闭正在使用的小屋，再运行安装或卸载程序。"); }
    }

    private static void Extract(string target)
    {
        Directory.CreateDirectory(target);
        var root = Path.GetFullPath(target).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        using (var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("CabinPayload"))
        using (var zip = new ZipArchive(resource,ZipArchiveMode.Read))
        {
            foreach (var item in zip.Entries)
            {
                var file = Path.GetFullPath(Path.Combine(root,item.FullName));
                if (!file.StartsWith(root,StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("安装包包含无法识别的文件路径。");
                if (String.IsNullOrEmpty(item.Name)) Directory.CreateDirectory(file);
                else
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    item.ExtractToFile(file);
                }
            }
        }
        if (!File.Exists(Path.Combine(root,AppExe)) || !File.Exists(Path.Combine(root,"app","index.html")))
            throw new IOException("安装包的文件不完整。");
    }

    private static void Install()
    {
        ReplaceProgramFiles(InstallRoot,CabinStore.Home);
        var shellType = Type.GetTypeFromProgID("WScript.Shell",true);
        dynamic shell = Activator.CreateInstance(shellType);
        dynamic shortcut = shell.CreateShortcut(StartLink);
        shortcut.TargetPath = Path.Combine(InstallRoot,AppExe);
        shortcut.WorkingDirectory = InstallRoot;
        shortcut.Description = Name;
        shortcut.Save();
        using (var entry = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            entry.SetValue("DisplayName",Name);
            entry.SetValue("DisplayVersion",Version);
            entry.SetValue("InstallLocation",InstallRoot);
            entry.SetValue("DisplayIcon",Path.Combine(InstallRoot,AppExe));
            entry.SetValue("UninstallString",((char)34).ToString() + Path.Combine(InstallRoot,SetupExe) + (char)34 + " --uninstall");
            entry.SetValue("NoModify",1,RegistryValueKind.DWord);
            entry.SetValue("NoRepair",1,RegistryValueKind.DWord);
        }
    }

    internal static void ReplaceProgramFiles(string installRoot, string profile)
    {
        var parent = Path.GetDirectoryName(installRoot);
        Directory.CreateDirectory(parent);
        var staging = Path.Combine(parent,"CatCabin-new-" + Guid.NewGuid().ToString("N"));
        var old = Path.Combine(parent,"CatCabin-old-" + Guid.NewGuid().ToString("N"));
        try
        {
            Extract(staging);
            CopySetup(Path.Combine(staging,SetupExe));
            CabinStore.SnapshotBeforeInstall(profile);
            if (Directory.Exists(installRoot)) Directory.Move(installRoot,old);
            try { Directory.Move(staging,installRoot); }
            catch { if (Directory.Exists(old)) Directory.Move(old,installRoot); throw; }
            if (Directory.Exists(old))
            {
                // The new program is in place. Cleanup must not interrupt installation.
                try { DeleteProgramFolder(old); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
        finally { if (Directory.Exists(staging)) DeleteProgramFolder(staging); }
    }
}
