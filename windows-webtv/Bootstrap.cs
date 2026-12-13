using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Windows.Forms;

internal static class Bootstrap
{
    const string Marker = "JSWEBTV-PAYLOAD!";
    const int FooterSize = 32;
    const int MaxPlaylistBytes = 2 * 1024 * 1024;

    [STAThread]
    static int Main()
    {
        string temporary = Path.Combine(Path.GetTempPath(), "JSWebTV-" + Guid.NewGuid().ToString("N"));
        try
        {
            string installer = Path.Combine(temporary, "JS-Studio-WebTV-Setup.exe");
            using (var reader = new BinaryReader(File.OpenRead(Application.ExecutablePath)))
            {
                Stream data = reader.BaseStream;
                data.Seek(-FooterSize, SeekOrigin.End);
                long installerLength = reader.ReadInt64();
                long playlistLength = reader.ReadInt64();
                string marker = Encoding.ASCII.GetString(reader.ReadBytes(16));
                long available = data.Length - FooterSize;
                if (marker != Marker || installerLength < 1024 || installerLength > available ||
                    playlistLength < 1 || playlistLength > MaxPlaylistBytes || playlistLength > available - installerLength)
                    throw new InvalidDataException("O arquivo de instalação está incompleto.");

                Directory.CreateDirectory(temporary);
                data.Position = available - installerLength - playlistLength;
                Extract(data, installer, installerLength);
                Extract(data, Path.Combine(temporary, "starter-channels.m3u"), playlistLength);
            }

            using (var child = Process.Start(new ProcessStartInfo(installer) { UseShellExecute = true }))
            {
                if (child == null) throw new InvalidOperationException("O instalador não abriu.");
                child.WaitForExit();
                return child.ExitCode;
            }
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "JS Studio WebTV", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
        finally
        {
            try
            {
                if (Directory.Exists(temporary)) Directory.Delete(temporary, true);
            }
            catch (IOException) {}
            catch (UnauthorizedAccessException) {}
        }
    }

    static void Extract(Stream source, string target, long remaining)
    {
        var buffer = new byte[65536];
        using (var destination = File.Open(target, FileMode.CreateNew, FileAccess.Write))
        {
            while (remaining > 0)
            {
                int count = source.Read(buffer, 0, (int)Math.Min(buffer.Length, remaining));
                if (count == 0) throw new EndOfStreamException("O arquivo de instalação está incompleto.");
                destination.Write(buffer, 0, count);
                remaining -= count;
            }
        }
    }
}
