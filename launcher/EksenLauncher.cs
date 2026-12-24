// Windows launch shim. The CAD engine and UI are in the adjacent Eksen files.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class EksenLauncher {
    static string FindBin(string path) {
        if (String.IsNullOrWhiteSpace(path)) return null;
        path=Environment.ExpandEnvironmentVariables(path.Trim().Trim('"'));
        if (File.Exists(path)) path=Path.GetDirectoryName(path);
        foreach (string p in new[] {path,Path.Combine(path,"bin")}) {
            if (File.Exists(Path.Combine(p,"FreeCAD.pyd")) && File.Exists(Path.Combine(p,"python.exe")))
                return Path.GetFullPath(p);
        }
        return null;
    }
    static IEnumerable<string> Roots(string root) {
        yield return root;
        yield return Path.GetDirectoryName(root.TrimEnd(Path.DirectorySeparatorChar));
        yield return Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        yield return Environment.GetEnvironmentVariable("ProgramW6432");
        yield return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
    }
    static string Search(string root) {
        string bin=FindBin(Environment.GetEnvironmentVariable("EKSEN_FREECAD_BIN"));
        if (bin!=null) return bin;
        foreach (string parent in Roots(root)) {
            if (String.IsNullOrEmpty(parent)||!Directory.Exists(parent)) continue;
            string[] dirs;
            try { dirs=Directory.GetDirectories(parent,"FreeCAD*"); }
            catch (UnauthorizedAccessException) { continue; }
            Array.Sort(dirs,StringComparer.OrdinalIgnoreCase);
            Array.Reverse(dirs);
            foreach (string dir in dirs) {
                bin=FindBin(dir);
                if (bin!=null) return bin;
            }
        }
        return null;
    }
    [STAThread]
    static int Main(string[] args) {
        bool test=args.Length==1&&args[0]=="--no-browser";
        try {
            string root=AppDomain.CurrentDomain.BaseDirectory;
            if (!File.Exists(Path.Combine(root,"server.py"))||!Directory.Exists(Path.Combine(root,"ui")))
                throw new InvalidOperationException("ZIP'in hepsini aynı klasöre çıkar.");
            string bin=Search(root);
            if (bin==null&&!test) {
                using (var select=new OpenFileDialog()) {
                    select.Title="FreeCAD kurulumundaki FreeCAD.exe dosyasını seç";
                    select.Filter="FreeCAD|FreeCAD.exe|Uygulama|*.exe";
                    if (select.ShowDialog()==DialogResult.OK) bin=FindBin(select.FileName);
                }
            }
            if (bin==null) throw new InvalidOperationException("FreeCAD 1.0+ bulunamadı. FreeCAD, Python ve CAM bileşenleri gerekli.");
            var start=new ProcessStartInfo(Path.Combine(bin,"python.exe"),
                "-B -s server.py"+(test?" --no-browser":""));
            start.WorkingDirectory=root;
            start.UseShellExecute=false;
            start.EnvironmentVariables["EKSEN_FREECAD_BIN"]=bin;
            start.EnvironmentVariables["PATH"]=bin+";"+Environment.GetEnvironmentVariable("PATH");
            start.EnvironmentVariables.Remove("PYTHONHOME");
            start.EnvironmentVariables.Remove("PYTHONPATH");
            using (var child=Process.Start(start)) {
                if (child==null) throw new InvalidOperationException("Geometri motoru başlatılamadı.");
                child.WaitForExit();
                return child.ExitCode;
            }
        } catch (Exception ex) {
            Console.Error.WriteLine(ex.Message);
            if(!test)MessageBox.Show(ex.Message,"Eksen",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
