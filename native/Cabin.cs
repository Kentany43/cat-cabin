using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Automation;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shell;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;

[assembly:System.Reflection.AssemblyTitle("大猫大猫教教教")]
[assembly:System.Reflection.AssemblyVersion("1.5.1.0")]

namespace CatCabin
{
    internal static class Program
    {
        [STAThread]
        private static int Main(string[] args)
        {
            var testRoot = args.Length == 2 && args[0] == "--test-root" ? Path.GetFullPath(args[1]) : null;
            var home = testRoot ?? CabinStore.Home;
            var mutexName = "CatCabin.Window." + (testRoot == null ? "current" : testRoot.GetHashCode().ToString("X8"));
            bool created;
            using (var gate = new Mutex(true, mutexName, out created))
            {
                if (!created)
                {
                    MessageBox.Show("小屋已经打开了，可以从 Windows 任务栏找到它。", "大猫大猫教教教");
                    return 0;
                }
                var app = new Application { ShutdownMode = ShutdownMode.OnMainWindowClose };
                return app.Run(new CabinWindow(home));
            }
        }
    }

    internal sealed class CabinWindow : Window
    {
        internal const string AppTitle = "大猫大猫教教教";
        private readonly string profile, stateFile, assetDirectory;
        private readonly WebView2 page = new WebView2();
        private readonly RoomAudio audio, music;
        private readonly Grid caption = new Grid();
        private readonly Border frame = new Border();
        private readonly Dictionary<string, Brush> wallBrushes = new Dictionary<string, Brush>();
        private Button maximize;
        private PetWindow pet;
        private ClockWindow clock;
        private Window notice;
        private DispatcherTimer noticeTimer;
        private HwndSource source;
        private bool petOn, petSound, clockOn, closing, recovered, hotkeyRegistered;
        private const int HotkeyId = 377;
        private static readonly Uri AppUri = new Uri("https://catcabin.local/index.html");
        [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);
        [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr window, int id);

        public CabinWindow(string root)
        {
            profile = root;
            stateFile = Path.Combine(root, CabinStore.FileName);
            assetDirectory = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"app","assets");
            Action<int,string> soundStatus = (request, status) => Send(new Dictionary<string,object> {
                {"type","sound-status"}, {"request",request}, {"status",status}
            });
            audio = new RoomAudio(assetDirectory,soundStatus);
            music = new RoomAudio(assetDirectory,soundStatus);
            Title = AppTitle;
            var workArea = SystemParameters.WorkArea;
            Width = Math.Min(1220, workArea.Width - 24);
            Height = Math.Min(830, workArea.Height - 24);
            MinWidth = Math.Min(800, Width);
            MinHeight = Math.Min(585, Height);
            Left = workArea.Left + (workArea.Width - Width) / 2;
            Top = workArea.Top + (workArea.Height - Height) / 2;
            WindowStartupLocation = WindowStartupLocation.Manual;
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.CanResize;
            WindowChrome.SetWindowChrome(this, new WindowChrome {
                CaptionHeight = 34,
                ResizeBorderThickness = new Thickness(6),
                GlassFrameThickness = new Thickness(0),
                CornerRadius = new CornerRadius(0),
                UseAeroCaptionButtons = false
            });
            var iconPath = Path.Combine(assetDirectory,"cat-icon.png");
            if (File.Exists(iconPath)) Icon = new BitmapImage(new Uri(iconPath));
            Content = CreateFrame();
            SetCaptionTheme("welcome");
            Loaded += Open;
            SourceInitialized += delegate {
                source = (HwndSource)PresentationSource.FromVisual(this);
                source.AddHook(WndProc);
                hotkeyRegistered = RegisterHotKey(source.Handle, HotkeyId, 0x4003, 0x4D);
            };
            Activated += delegate { RefreshClock(); };
            Deactivated += delegate { RefreshClock(); };
            StateChanged += delegate { RefreshFrame(); RefreshClock(); };
            Closed += delegate {
                closing = true;
                audio.Dispose();
                music.Dispose();
                if (source != null && hotkeyRegistered) UnregisterHotKey(source.Handle,HotkeyId);
                if (clock != null) clock.Close();
                if (pet != null) pet.Close();
                if (noticeTimer != null) noticeTimer.Stop();
                if (notice != null) notice.Close();
                page.Dispose();
            };
            RefreshFrame();
        }
        private UIElement CreateFrame()
        {
            var root = new Grid();
            root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(40) });
            root.RowDefinitions.Add(new RowDefinition());
            var mark = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(13,0,0,0) };
            var cat = new Image { Source = Icon, Width = 22, Height = 22, Margin = new Thickness(0,0,8,0) };
            RenderOptions.SetBitmapScalingMode(cat, BitmapScalingMode.NearestNeighbor);
            mark.Children.Add(cat);
            mark.Children.Add(new TextBlock { Text = AppTitle, FontSize = 13, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center });
            caption.Children.Add(mark);
            var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Stretch, Margin = new Thickness(0,5,6,2) };
            buttons.Children.Add(CaptionButton("–", "最小化", () => SystemCommands.MinimizeWindow(this)));
            maximize = CaptionButton("□", "最大化", () => {
                if (WindowState == WindowState.Maximized) SystemCommands.RestoreWindow(this);
                else SystemCommands.MaximizeWindow(this);
            });
            buttons.Children.Add(maximize);
            buttons.Children.Add(CaptionButton("×", "关闭", () => SystemCommands.CloseWindow(this)));
            caption.Children.Add(buttons);
            root.Children.Add(caption);
            Grid.SetRow(page,1);
            root.Children.Add(page);
            frame.Child = root;
            return frame;
        }
        private static Button CaptionButton(string glyph, string name, Action command)
        {
            var button = new Button { Content = glyph, ToolTip = name, Width = 44, Padding = new Thickness(0),
                FontSize = 19, FontFamily = new FontFamily("Consolas"), Margin = new Thickness(1,0,1,0), BorderThickness = new Thickness(0) };
            AutomationProperties.SetName(button,name);
            WindowChrome.SetIsHitTestVisibleInChrome(button,true);
            button.Click += delegate { command(); };
            return button;
        }
        private void RefreshFrame()
        {
            bool expanded = WindowState == WindowState.Maximized;
            frame.BorderThickness = expanded ? new Thickness(0) : new Thickness(2);
            maximize.Content = expanded ? "❐" : "□";
            maximize.ToolTip = expanded ? "还原窗口" : "最大化";
            AutomationProperties.SetName(maximize,(string)maximize.ToolTip);
        }
        private void SetCaptionTheme(string theme)
        {
            if (theme != "study" && theme != "rest") theme = "welcome";
            var light = theme == "study";
            Brush wall;
            if (!wallBrushes.TryGetValue(theme,out wall))
            {
                var file = Path.Combine(assetDirectory,"brick-" + theme + "-caption.png");
                if (File.Exists(file))
                {
                    var image = new BitmapImage(new Uri(file));
                    var tile = new ImageBrush(image) {
                        TileMode = TileMode.Tile, Stretch = Stretch.Fill,
                        ViewportUnits = BrushMappingMode.Absolute, Viewport = new Rect(0,0,image.PixelWidth*2,image.PixelHeight*2)
                    };
                    RenderOptions.SetBitmapScalingMode(tile,BitmapScalingMode.NearestNeighbor);
                    wall = tile;
                }
                else wall = new SolidColorBrush(light ? Color.FromRgb(191,209,190) : Color.FromRgb(76,53,44));
                wall.Freeze();
                wallBrushes[theme] = wall;
            }
            var text = new SolidColorBrush(light ? Color.FromRgb(37,56,44) : Color.FromRgb(255,234,206));
            var controls = new SolidColorBrush(light ? Color.FromRgb(222,233,218) : Color.FromRgb(92,59,50));
            caption.Background = wall;
            TextElement.SetForeground(caption,text);
            frame.BorderBrush = new SolidColorBrush(light ? Color.FromRgb(92,120,101) : Color.FromRgb(113,75,59));
            foreach (var button in ((StackPanel)caption.Children[1]).Children)
            {
                var control = (Button)button;
                control.Foreground = text;
                control.Background = controls;
            }
        }
        private async void Open(object sender, RoutedEventArgs args)
        {
            try
            {
                Directory.CreateDirectory(profile);
                var ui = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(profile,"webview"), new CoreWebView2EnvironmentOptions("--disable-background-timer-throttling --disable-renderer-backgrounding"));
                await page.EnsureCoreWebView2Async(env);
                if (closing) return;
                var core = page.CoreWebView2;
                core.SetVirtualHostNameToFolderMapping("catcabin.local", ui, CoreWebView2HostResourceAccessKind.DenyCors);
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
                core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) { e.Cancel = e.Uri != AppUri.AbsoluteUri; };
                core.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e) { e.State = CoreWebView2PermissionState.Deny; };
                core.WebMessageReceived += Message;
                core.Navigate(AppUri.AbsoluteUri);
            }
            catch (Exception error)
            {
                MessageBox.Show(this, "小屋暂时无法打开。请确认 Windows 11 的 Microsoft Edge WebView2 运行时可用。\n\n" + error.Message, AppTitle);
                Close();
            }
        }
        private void Send(Dictionary<string,object> message)
        {
            if (!closing && page.CoreWebView2 != null) page.CoreWebView2.PostWebMessageAsJson(CabinStore.Json.Serialize(message));
        }
        private void SendNotice(string text)
        {
            Send(new Dictionary<string,object> { {"type","notice"}, {"text",text} });
        }
        private Dictionary<string,object> LoadActive()
        {
            return CabinStore.LoadActive(stateFile,out recovered);
        }
        private void Message(object sender, CoreWebView2WebMessageReceivedEventArgs args)
        {
            if (args.Source != AppUri.AbsoluteUri || closing) return;
            if (args.WebMessageAsJson.Length > CabinStore.MaxSize) { SendNotice("本机记录超过 24 MB。"); return; }
            var type = "";
            try
            {
                var doc = CabinStore.Map(CabinStore.Json.DeserializeObject(args.WebMessageAsJson));
                type = CabinStore.Text(doc,"type");
                var player = CabinStore.Text(doc,"channel") == "music" ? music : audio;
                switch (type)
                {
                    case "load":
                        Send(new Dictionary<string,object> { {"type","loaded"}, {"state",LoadActive()} });
                        if (recovered) SendNotice("已从本机上一次保存恢复记录。");
                        if (!hotkeyRegistered) SendNotice("快捷键 Ctrl + Alt + M 正被其他程序使用。可在设置里隐藏大猫。");
                        break;
                    case "save":
                        var state = CabinStore.Map(CabinStore.Get(doc,"state"));
                        if (Equals(CabinStore.Get(state,"version"),1)) CabinStore.Write(stateFile,state);
                        break;
                    case "theme":
                        SetCaptionTheme(CabinStore.Text(doc,"room"));
                        break;
                    case "sound-play":
                        player.Play(CabinStore.Text(doc,"sound"), (int)CabinStore.Number(doc,"request",0,Int32.MaxValue,0),
                            CabinStore.Number(doc,"volume",0,100,55)/100);
                        break;
                    case "sound-stop": player.Stop(); break;
                    case "sound-volume": player.Volume(CabinStore.Number(doc,"volume",0,100,55)/100); break;
                    case "sound-test": audio.Cue("sound-test", .70); break;
                    case "sound-meow": audio.Cue("meow", .45); break;
                    case "cat":
                        if (pet != null)
                        {
                            pet.Pose(CabinStore.Text(doc,"sprite"), CabinStore.Text(doc,"effect"));
                            var words = CabinStore.Text(doc,"text");
                            if (pet.IsVisible && words.Length > 0) pet.Say(words.Substring(0,Math.Min(100,words.Length)));
                        }
                        break;
                    case "pet":
                        petOn = CabinStore.Flag(doc,"enabled");
                        petSound = CabinStore.Flag(doc,"sound");
                        if (!petOn) { if (pet != null) pet.Hide(); break; }
                        if (pet == null) pet = new PetWindow(assetDirectory,profile, () => {
                            if (petSound) audio.Cue("meow", .65);
                        });
                        pet.ResizeCat(CabinStore.Number(doc,"scale",50,175,100) / 100, CabinStore.Number(doc,"opacity",25,100,100) / 100);
                        if (!pet.IsVisible) pet.Show();
                        break;
                    case "timer":
                        clockOn = CabinStore.Flag(doc,"visible");
                        if (clockOn)
                        {
                            if (clock == null) clock = new ClockWindow(command => {
                                Send(new Dictionary<string,object> { {"type", "overlay-" + command} });
                                if (command == "switch") { WindowState = WindowState.Normal; Activate(); }
                            });
                            clock.Update(CabinStore.Text(doc,"time"), CabinStore.Text(doc,"stage"), CabinStore.Flag(doc,"running"));
                        }
                        RefreshClock();
                        break;
                    case "notice":
                        var text = CabinStore.Text(doc,"text");
                        if (text.Length > 0 && (!IsActive || WindowState == WindowState.Minimized)) PopNotice(text.Substring(0,Math.Min(180,text.Length)));
                        if (CabinStore.Flag(doc,"sound")) SystemSounds.Asterisk.Play();
                        break;
                    case "backup": Backup(CabinStore.Map(CabinStore.Get(doc,"state"))); break;
                    case "restore": Restore(); break;
                    case "source":
                        Uri link;
                        if (Uri.TryCreate(CabinStore.Text(doc,"url"),UriKind.Absolute,out link) &&
                            link.Scheme==Uri.UriSchemeHttps && link.IsDefaultPort && link.UserInfo=="")
                        {
                            var sites = new HashSet<string> { "www.bilibili.com","whc.unesco.org","ich.unesco.org","www.cnsa.gov.cn","www.cppcc.gov.cn","www.mod.gov.cn",
                                "www.liannan.gov.cn","www.sz.gov.cn","www.neac.gov.cn","www.nobelprize.org",
                                "www.sdcourt.gov.cn","www.shwm.gov.cn","www.yzrdw.gov.cn","www.quanzhou.gov.cn",
                                "www.locpg.gov.cn","www.beijing.gov.cn","www.haizhu.gov.cn" };
                            if (sites.Contains(link.Host)) Process.Start(new ProcessStartInfo(link.AbsoluteUri) { UseShellExecute=true });
                        }
                        break;
                }
            }
            catch (Exception error)
            {
                if (type == "load")
                {
                    MessageBox.Show(this,"本机记录无法读取。记录仍留在原位。\n\n" + error.Message,AppTitle);
                    Close();
                }
                else SendNotice((type == "save" ? "刚才的修改没能保存。 " : "这次操作没能完成。 ") + error.Message);
            }
        }
        private void Backup(Dictionary<string,object> data)
        {
            var picker = new SaveFileDialog { AddExtension=true, DefaultExt=".json", Filter="大猫小屋备份 (*.json)|*.json", FileName="大猫小屋-" + DateTime.Now.ToString("yyyy-MM-dd_HHmmss") + ".json" };
            if (picker.ShowDialog(this) != true) return;
            var target = Path.GetFullPath(picker.FileName);
            if (String.Equals(target,stateFile,StringComparison.OrdinalIgnoreCase) ||
                String.Equals(target,stateFile + ".previous",StringComparison.OrdinalIgnoreCase) ||
                target.StartsWith(AppDomain.CurrentDomain.BaseDirectory,StringComparison.OrdinalIgnoreCase))
                throw new IOException("请将备份存到文档文件夹、U 盘或其他位置。");
            CabinStore.Export(target,data);
            SendNotice("备份已保存，并已重新读取验证。 " + Path.GetFileName(target));
        }
        private void Restore()
        {
            var picker = new OpenFileDialog { CheckFileExists=true, Multiselect=false, Filter="大猫小屋备份 (*.json)|*.json" };
            if (picker.ShowDialog(this) != true) return;
            var next = CabinStore.Restore(stateFile,picker.FileName);
            Send(new Dictionary<string,object> { {"type","restored"}, {"state",next} });
        }
        private void RefreshClock()
        {
            if (clock == null || closing) return;
            if (clockOn && (WindowState == WindowState.Minimized || !IsActive)) { if (!clock.IsVisible) clock.Show(); }
            else clock.Hide();
        }
        private void PopNotice(string text)
        {
            if (notice != null) notice.Close();
            if (noticeTimer != null) noticeTimer.Stop();
            var area = SystemParameters.WorkArea;
            notice = new Window { WindowStyle=WindowStyle.None, ResizeMode=ResizeMode.NoResize, ShowActivated=false, ShowInTaskbar=false, Topmost=true,
                Width=325, SizeToContent=SizeToContent.Height, Left=area.Right-343, Top=area.Bottom-147 };
            var content = new DockPanel { Background=WidgetColors.Paper, LastChildFill=true, Margin=new Thickness(9) };
            var dismiss = new Button { Content="×", MinWidth=32, Margin=new Thickness(9,0,0,0), Padding=new Thickness(4) };
            dismiss.Click += delegate { if (notice != null) notice.Close(); notice = null; };
            DockPanel.SetDock(dismiss,Dock.Right);
            content.Children.Add(dismiss);
            content.Children.Add(new TextBlock { Text=text, TextWrapping=TextWrapping.Wrap, Foreground=WidgetColors.Ink, FontSize=15, Padding=new Thickness(6) });
            notice.Content = content;
            notice.Show();
            noticeTimer = new DispatcherTimer { Interval=TimeSpan.FromSeconds(8.5) };
            noticeTimer.Tick += delegate { if (notice != null) notice.Close(); notice=null; noticeTimer.Stop(); };
            noticeTimer.Start();
        }
        private IntPtr WndProc(IntPtr hwnd,int message,IntPtr wParam,IntPtr lParam,ref bool handled)
        {
            if (message == 0x312 && wParam.ToInt32() == HotkeyId)
            {
                petOn = !petOn;
                if (!petOn && pet != null) pet.Hide();
                Send(new Dictionary<string,object> { {"type","pet-visibility"}, {"enabled",petOn} });
                handled = true;
            }
            return IntPtr.Zero;
        }
    }

    internal sealed class RoomAudio : IDisposable
    {
        private static readonly HashSet<string> Sounds = new HashSet<string> {
            "study-rain","study-library","study-pink","rain","library","forest","music","fire",
            "birdsong","ocean","soft-piano","ambient-keys"
        };
        private readonly string directory;
        private readonly Action<int,string> status;
        private readonly DispatcherTimer fade = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(25) };
        private MediaPlayer current, retiring, cue;
        private double level, startingVolume;
        private DateTime fadeStart;

        public RoomAudio(string assets, Action<int,string> send)
        {
            directory = assets;
            status = send;
            fade.Tick += FadeTick;
        }
        private Uri AudioFile(string name)
        {
            return new Uri(Path.Combine(directory,"windows-audio",name + ".wav"));
        }
        public void Play(string sound,int request,double volume)
        {
            Stop();
            if (!Sounds.Contains(sound)) { status(request,"failed"); return; }
            level = volume;
            var player = new MediaPlayer { Volume = 0 };
            current = player;
            player.MediaOpened += delegate {
                if (player != current) return;
                player.Volume = level;
                player.Play();
                status(request,"playing");
            };
            player.MediaEnded += delegate {
                if (player != current) return;
                player.Position = TimeSpan.Zero;
                player.Play();
            };
            player.MediaFailed += delegate {
                if (player != current) return;
                current = null;
                player.Close();
                status(request,"failed");
            };
            try { player.Open(AudioFile(sound)); }
            catch (Exception) { current = null; player.Close(); status(request,"failed"); }
        }
        public void Volume(double volume)
        {
            level = volume;
            if (current != null) current.Volume = level;
        }
        public void Stop()
        {
            if (current == null) return;
            if (retiring != null) retiring.Close();
            retiring = current;
            current = null;
            startingVolume = retiring.Volume;
            fadeStart = DateTime.UtcNow;
            fade.Start();
        }
        private void FadeTick(object sender,EventArgs args)
        {
            double remaining = 1 - (DateTime.UtcNow - fadeStart).TotalMilliseconds / 260;
            if (retiring != null && remaining > 0) { retiring.Volume = startingVolume * remaining; return; }
            fade.Stop();
            if (retiring != null) retiring.Close();
            retiring = null;
        }
        public void Cue(string sound,double volume)
        {
            if (cue != null) cue.Close();
            var player = new MediaPlayer { Volume = volume };
            cue = player;
            player.MediaOpened += delegate { if (cue == player) player.Play(); };
            player.MediaEnded += delegate { if (cue == player) { cue = null; player.Close(); } };
            player.MediaFailed += delegate {
                if (cue != player) return;
                cue = null;
                player.Close();
                if (sound == "sound-test") status(0,"test-failed");
            };
            try { player.Open(AudioFile(sound)); }
            catch (Exception) { cue = null; player.Close(); if (sound == "sound-test") status(0,"test-failed"); }
        }
        public void Dispose()
        {
            fade.Stop();
            if (current != null) current.Close();
            if (retiring != null) retiring.Close();
            if (cue != null) cue.Close();
            current = retiring = cue = null;
        }
    }

    internal static class WidgetColors
    {
        public static readonly Brush Ink = new SolidColorBrush(Color.FromRgb(41,59,52));
        public static readonly Brush Paper = new SolidColorBrush(Color.FromRgb(227,236,223));
        public static readonly Brush Edge = new SolidColorBrush(Color.FromRgb(112,138,124));
    }

    internal sealed class ClockWindow : Window
    {
        private readonly TextBlock digits = new TextBlock { FontFamily=new FontFamily("Consolas"), FontSize=20, FontWeight=FontWeights.Bold, VerticalAlignment=VerticalAlignment.Center, Foreground=WidgetColors.Ink };
        private readonly TextBlock stage = new TextBlock { FontSize=13, VerticalAlignment=VerticalAlignment.Center, Foreground=WidgetColors.Ink };
        private readonly Button toggle = new Button { MinWidth=53, Padding=new Thickness(5), Margin=new Thickness(5,0,0,0) };
        public ClockWindow(Action<string> command)
        {
            Topmost=true; ShowActivated=false; ShowInTaskbar=false; WindowStyle=WindowStyle.None;
            ResizeMode=ResizeMode.NoResize; AllowsTransparency=true; Background=Brushes.Transparent;
            Width=263; Height=51; Opacity=.91;
            var area=SystemParameters.WorkArea;
            Left=area.Right-Width-20; Top=area.Top+17;
            var buttons = new StackPanel { Orientation=Orientation.Horizontal, Margin=new Thickness(8,3,8,3) };
            digits.Margin=new Thickness(0,0,6,0);
            var change=new Button { Content="换房间", Padding=new Thickness(6), Margin=new Thickness(5,0,0,0) };
            toggle.Click += delegate { command("toggle"); };
            change.Click += delegate { command("switch"); };
            buttons.Children.Add(digits); buttons.Children.Add(stage); buttons.Children.Add(toggle); buttons.Children.Add(change);
            var frame = new Border { Background=WidgetColors.Paper, BorderBrush=WidgetColors.Edge, BorderThickness=new Thickness(2), Child=buttons };
            digits.MouseLeftButtonDown += delegate { try { DragMove(); } catch (InvalidOperationException) {} };
            Content=frame;
        }
        public void Update(string time,string mode,bool running)
        {
            digits.Text=time; stage.Text=mode; toggle.Content=running ? "暂停" : "继续";
        }
    }

    internal sealed class PetWindow : Window
    {
        private readonly string assets, location;
        private readonly Image cat = new Image { Width=128, Height=88, Stretch=Stretch.Uniform };
        private readonly Border bubble;
        private readonly TextBlock bubbleText = new TextBlock { TextWrapping=TextWrapping.Wrap, MaxWidth=145, FontSize=12, Foreground=WidgetColors.Ink };
        private readonly Dictionary<string,BitmapSource> sprites = new Dictionary<string,BitmapSource>();
        private readonly DispatcherTimer animation = new DispatcherTimer { Interval=TimeSpan.FromMilliseconds(790) };
        private readonly DispatcherTimer speech = new DispatcherTimer { Interval=TimeSpan.FromSeconds(5) };
        private readonly DispatcherTimer jump = new DispatcherTimer { Interval=TimeSpan.FromMilliseconds(260) };
        private readonly TranslateTransform hop = new TranslateTransform();
        private string pose = "cat-study";
        private int frameNumber;
        private bool touching;
        private Point press;
        private DateTime gestureUntil;

        public PetWindow(string directory,string data,Action onTouch)
        {
            assets=directory; location=Path.Combine(data,"pet.txt");
            Topmost=true; ShowActivated=false; ShowInTaskbar=false; WindowStyle=WindowStyle.None; ResizeMode=ResizeMode.NoResize;
            AllowsTransparency=true; Background=Brushes.Transparent; SizeToContent=SizeToContent.WidthAndHeight;
            RenderOptions.SetBitmapScalingMode(cat,BitmapScalingMode.NearestNeighbor);
            cat.RenderTransform=hop;
            var stack=new StackPanel { HorizontalAlignment=HorizontalAlignment.Center };
            bubble=new Border { Visibility=Visibility.Collapsed, Margin=new Thickness(2), Padding=new Thickness(6,3,6,3),
                BorderBrush=WidgetColors.Edge, BorderThickness=new Thickness(1), Background=WidgetColors.Paper, Child=bubbleText };
            stack.Children.Add(bubble); stack.Children.Add(cat);
            Content=stack;
            var area=SystemParameters.WorkArea;
            Left=area.Right-155; Top=area.Bottom-118;
            try
            {
                if (File.Exists(location))
                {
                    var coordinates=File.ReadAllText(location).Split(',');
                    double x,y;
                    if (coordinates.Length==2 && Double.TryParse(coordinates[0],NumberStyles.Float,CultureInfo.InvariantCulture,out x) &&
                        Double.TryParse(coordinates[1],NumberStyles.Float,CultureInfo.InvariantCulture,out y) &&
                        !Double.IsNaN(x) && !Double.IsNaN(y) && !Double.IsInfinity(x) && !Double.IsInfinity(y) &&
                        x>=area.Left-5 && x<=area.Right-35 && y>=area.Top && y<=area.Bottom-35)
                    { Left=x; Top=y; }
                }
            }
            catch (IOException) {}
            cat.MouseLeftButtonDown += delegate(object sender, MouseButtonEventArgs e) {
                touching = true;
                press = e.GetPosition(cat);
                cat.CaptureMouse();
                e.Handled = true;
            };
            cat.MouseMove += delegate(object sender, MouseEventArgs e) {
                if (!touching || e.LeftButton != MouseButtonState.Pressed) return;
                var cursor = e.GetPosition(cat);
                if (Math.Abs(cursor.X-press.X) < SystemParameters.MinimumHorizontalDragDistance &&
                    Math.Abs(cursor.Y-press.Y) < SystemParameters.MinimumVerticalDragDistance) return;
                touching = false;
                cat.ReleaseMouseCapture();
                try { DragMove(); File.WriteAllText(location,Left.ToString(CultureInfo.InvariantCulture) + "," + Top.ToString(CultureInfo.InvariantCulture)); }
                catch (InvalidOperationException) {}
                catch (IOException) {}
            };
            cat.MouseLeftButtonUp += delegate(object sender, MouseButtonEventArgs e) {
                if (!touching) return;
                touching = false;
                cat.ReleaseMouseCapture();
                Pose(pose,"pet");
                onTouch();
                e.Handled = true;
            };
            cat.LostMouseCapture += delegate { touching = false; };
            cat.MouseRightButtonDown += delegate { Say("可以拖动大猫。Ctrl + Alt + M 隐藏。"); };
            animation.Tick += delegate { NextFrame(); };
            speech.Tick += delegate { speech.Stop(); bubble.Visibility=Visibility.Collapsed; };
            jump.Tick += delegate { jump.Stop(); hop.Y=0; if (gestureUntil!=DateTime.MinValue) { gestureUntil=DateTime.MinValue; SetSprite(pose); } };
            IsVisibleChanged += delegate { if (IsVisible) animation.Start(); else animation.Stop(); };
            Closed += delegate { animation.Stop(); speech.Stop(); jump.Stop(); };
            SetSprite(pose);
        }
        public void ResizeCat(double scale,double opacity)
        {
            cat.Width=128*scale; cat.Height=88*scale; Opacity=opacity;
        }
        public void Pose(string name,string effect)
        {
            if (name=="cat-study" || name=="cat-sleep" || name=="cat-resting" || name=="cat-stretch" || name=="cat-moss" ||
                name=="cat-book" || name=="cat-amber" || name=="cat-cloud" || name=="cat-sleep-amber" || name=="cat-sleep-cloud")
            { pose=name; SetSprite(pose); }
            if (effect=="hop" && SystemParameters.ClientAreaAnimation) { hop.Y=-9; jump.Stop(); jump.Start(); }
            if (effect=="pet")
            {
                SetSprite(pose.StartsWith("cat-sleep") ? "cat-sleep-meow" : "cat-meow");
                gestureUntil=DateTime.UtcNow.AddMilliseconds(500);
                jump.Stop();
                jump.Start();
            }
        }
        public void Say(string words)
        {
            bubbleText.Text=words;
            bubble.Visibility=Visibility.Visible;
            speech.Stop();
            speech.Start();
        }
        private void NextFrame()
        {
            if (!SystemParameters.ClientAreaAnimation) return;
            if (DateTime.UtcNow<gestureUntil) return;
            frameNumber=(frameNumber+1)%12;
            string next=pose;
            if (pose=="cat-study")
            {
                if (frameNumber==2) next="cat-blink";
                if (frameNumber==6) next="cat-tail";
                if (frameNumber==8) next="cat-paw";
                if (frameNumber==9) next="cat-ear";
                if (frameNumber==10) next="cat-book";
            }
            else if (pose=="cat-sleep" && frameNumber==9) next="cat-sleep-stretch";
            else if (pose=="cat-sleep" && frameNumber%4==1) next="cat-sleep-breathe";
            SetSprite(next);
        }
        private void SetSprite(string name)
        {
            BitmapSource source;
            if (!sprites.TryGetValue(name,out source))
            {
                var file=Path.Combine(assets,name+".png");
                if (!File.Exists(file)) return;
                source=new BitmapImage(new Uri(file));
                source.Freeze();
                sprites[name]=source;
            }
            cat.Source=source;
        }
    }
}
