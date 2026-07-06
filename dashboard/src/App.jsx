import React, { useState, useEffect, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { 
  BarChart3, 
  Video, 
  Tv, 
  MessageSquare, 
  Settings, 
  Plug, 
  Plus, 
  RefreshCw, 
  Trash2, 
  Send, 
  CheckCircle, 
  Clock, 
  AlertTriangle,
  Play,
  Pause,
  TrendingUp,
  DollarSign,
  Eye,
  Sliders,
  Palette,
  Music,
  Upload,
  X,
  Volume2,
  VolumeX,
  Smartphone
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';

export default function App() {
  // Configuration Settings (stored in localStorage)
  const [supabaseUrl, setSupabaseUrl] = useState(localStorage.getItem('sf_supabase_url') || 'https://asednemwscdtetqwwuts.supabase.co');
  const [supabaseKey, setSupabaseKey] = useState(localStorage.getItem('sf_supabase_key') || 'sb_publishable_abUml6si1hpQxE-H2K1NNA_TxdSXSVm');
  const [n8nWebhookUrl, setN8nWebhookUrl] = useState(localStorage.getItem('sf_n8n_webhook_url') || 'https://n8n.tryam193.in/webhook/shorts-factory/jarvis-chat');
  
  const [isSupabaseConnected, setIsSupabaseConnected] = useState(false);
  const [supabaseClient, setSupabaseClient] = useState(null);
  
  // Navigation & Data
  const [activeTab, setActiveTab] = useState('analytics');
  const [assetSubTab, setAssetSubTab] = useState('captions'); // 'captions' or 'music'
  const [channels, setChannels] = useState([]);
  const [videos, setVideos] = useState([]);
  const [analyticsData, setAnalyticsData] = useState([]);
  const [captionStyles, setCaptionStyles] = useState([]);
  const [bgmTracks, setBgmTracks] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Modal Trigger Render
  const [showTriggerModal, setShowTriggerModal] = useState(false);
  const [selectedChannelForRender, setSelectedChannelForRender] = useState(null);
  const [isTriggeringRender, setIsTriggeringRender] = useState(false);
  const [renderOverrides, setRenderOverrides] = useState({
    topic: '',
    caption_style_name: '',
    bgm_name: '',
    voice_name: ''
  });

  // New Channel Input Form
  const [newChannel, setNewChannel] = useState({
    channel_name: '',
    handle: '',
    niche: '',
    posting_schedule: '0 12 * * *',
    youtube_credentials_id: ''
  });

  // Caption Creator Form (acting as editor too)
  const [newStyle, setNewStyle] = useState({
    style_name: '',
    font_name: 'STHeitiMedium.ttc',
    font_size: 72,
    text_fore_color: '#FFFFFF',
    text_background_color: '#000000',
    rounded_subtitle_background: true,
    stroke_color: '#000000',
    stroke_width: 2,
    active_word_color: '#FFCC00',
    subtitle_style: 'classic'
  });

  // BGM Uploader Form
  const [newBgm, setNewBgm] = useState({
    name: '',
    file_path_or_url: '',
    default_volume: 0.12,
    vibe: 'motivational'
  });

  // Music Player State
  const [currentPlayingTrack, setCurrentPlayingTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.5);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef(null);

  // Jarvis Chat State
  const [chatMessages, setChatMessages] = useState([
    { role: 'agent', text: "I'm Jarvis, your AI assistant for managing YouTube Shorts production. I can help you with:\n\n* **Checking channel status:** I see one channel registered, \"PhoenixForgeX\" in the fitness niche. However, it's pending YouTube credentials setup.\n* **Reviewing video jobs:** I can get you the status of recent renders.\n* **Analyzing performance:** I can pull analytics data on views, CTR, and revenue.\n* **Creating new videos:** I can kick off new video renders for you.\n\nWhat can I help you with today?" }
  ]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatBottomRef = useRef(null);

  // Initialize Supabase Client
  useEffect(() => {
    if (supabaseUrl && supabaseKey) {
      try {
        const client = createClient(supabaseUrl, supabaseKey);
        setSupabaseClient(client);
        // Test connection
        client.from('channels').select('count', { count: 'exact', head: true })
          .then(({ error }) => {
            if (error) {
              console.error('Supabase connection test failed:', error);
              setIsSupabaseConnected(false);
            } else {
              setIsSupabaseConnected(true);
            }
          });
      } catch (err) {
        console.error('Error creating Supabase client:', err);
        setIsSupabaseConnected(false);
      }
    } else {
      setIsSupabaseConnected(false);
    }
  }, [supabaseUrl, supabaseKey]);

  // Load Data once connected
  useEffect(() => {
    if (isSupabaseConnected && supabaseClient) {
      loadAllData();
      
      // Real-time listener to refresh video statuses dynamically!
      const channel = supabaseClient
        .channel('schema-db-changes')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'videos' },
          () => {
            loadAllData();
          }
        )
        .subscribe();

      return () => {
        supabaseClient.removeChannel(channel);
      };
    }
  }, [isSupabaseConnected, supabaseClient]);

  // Scroll to bottom of chat
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Audio lifecycle sync
  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(err => console.error("Error playing audio:", err));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, currentPlayingTrack]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      // 1. Fetch channels
      const { data: channelsData, error: errChan } = await supabaseClient
        .from('channels')
        .select('*')
        .order('channel_name', { ascending: true });
      if (errChan) throw errChan;
      setChannels(channelsData || []);

      // 2. Fetch videos
      const { data: videosData, error: errVid } = await supabaseClient
        .from('videos')
        .select('*, channels(channel_name)')
        .order('created_at', { ascending: false })
        .limit(50);
      if (errVid) throw errVid;
      setVideos(videosData || []);

      // 3. Fetch analytics
      const { data: analyticsLogs, error: errAnal } = await supabaseClient
        .from('analytics')
        .select('*, channels(channel_name)')
        .order('record_date', { ascending: true });
      if (errAnal) throw errAnal;
      setAnalyticsData(analyticsLogs || []);

      // 4. Fetch caption styles
      const { data: stylesData } = await supabaseClient
        .from('caption_styles')
        .select('*')
        .order('style_name', { ascending: true });
      setCaptionStyles(stylesData || []);

      // 5. Fetch bgm tracks
      const { data: musicData } = await supabaseClient
        .from('background_music')
        .select('*')
        .order('name', { ascending: true });
      setBgmTracks(musicData || []);

    } catch (e) {
      console.error('Error loading data from Supabase:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    localStorage.setItem('sf_supabase_url', supabaseUrl);
    localStorage.setItem('sf_supabase_key', supabaseKey);
    localStorage.setItem('sf_n8n_webhook_url', n8nWebhookUrl);
    alert('Settings saved successfully!');
    window.location.reload();
  };

  const handleAddChannel = async (e) => {
    e.preventDefault();
    if (!supabaseClient) return;
    try {
      const { error } = await supabaseClient
        .from('channels')
        .insert([newChannel]);
      if (error) throw error;
      alert('Channel added successfully!');
      setNewChannel({
        channel_name: '',
        handle: '',
        niche: '',
        posting_schedule: '0 12 * * *',
        youtube_credentials_id: ''
      });
      loadAllData();
    } catch (err) {
      alert('Error adding channel: ' + err.message);
    }
  };

  const handleDeleteChannel = async (id) => {
    if (!confirm('Are you sure you want to delete this channel? This will remove all associated videos and analytics.')) return;
    try {
      const { error } = await supabaseClient
        .from('channels')
        .delete()
        .eq('id', id);
      if (error) throw error;
      loadAllData();
    } catch (err) {
      alert('Error deleting channel: ' + err.message);
    }
  };

  const handleTriggerClick = (channel) => {
    setSelectedChannelForRender(channel);
    setRenderOverrides({
      topic: '',
      caption_style_name: '',
      bgm_name: '',
      voice_name: ''
    });
    setShowTriggerModal(true);
  };

  const handleTriggerRender = async (e) => {
    e.preventDefault();
    if (!n8nWebhookUrl) {
      alert('Please configure your n8n Jarvis Webhook URL in Settings first.');
      return;
    }
    setIsTriggeringRender(true);
    try {
      // 1. Fetch GCP Access Token from local Vite server proxy
      console.log('Fetching Google access token from local proxy...');
      const tokenRes = await fetch('/api/gcp-token');
      if (!tokenRes.ok) {
        throw new Error('Failed to generate GCP token. Ensure key.json is placed in your scratch directory.');
      }
      const tokenData = await tokenRes.json();
      const gcpAccessToken = tokenData.access_token;
      if (!gcpAccessToken) {
        throw new Error('GCP Token response did not contain access_token.');
      }

      // 2. Trigger n8n webhook with the token
      const controllerUrl = n8nWebhookUrl.replace('shorts-factory/jarvis-chat', 'shorts-factory/start-render');
      const response = await fetch(controllerUrl, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': 'tryam-shorts-factory'
        },
        body: JSON.stringify({ 
          channelId: selectedChannelForRender.id,
          channel_name: selectedChannelForRender.channel_name,
          channel_handle: selectedChannelForRender.handle,
          niche: selectedChannelForRender.niche,
          topic: renderOverrides.topic || undefined,
          caption_style_name: renderOverrides.caption_style_name || undefined,
          bgm_name: renderOverrides.bgm_name || undefined,
          voice_name: renderOverrides.voice_name || undefined,
          supabaseUrl: supabaseUrl,
          supabaseKey: supabaseKey,
          gcp_access_token: gcpAccessToken
        })
      });
      if (response.ok || response.status === 202) {
        alert('Render successfully triggered with selected assets!');
        setShowTriggerModal(false);
        loadAllData();
      } else {
        alert('Failed to trigger render: ' + response.statusText);
      }
    } catch (err) {
      alert('Error triggering render: ' + err.message);
    } finally {
      setIsTriggeringRender(false);
    }
  };

  const handleCreateCaptionStyle = async (e) => {
    e.preventDefault();
    if (!supabaseClient) return;
    try {
      const { error } = await supabaseClient
        .from('caption_styles')
        .upsert([newStyle], { onConflict: 'style_name' });
      if (error) throw error;
      alert('Caption Style saved successfully!');
      loadAllData();
    } catch (err) {
      alert('Error saving style: ' + err.message);
    }
  };

  const handleAddBgmTrack = async (e) => {
    e.preventDefault();
    if (!supabaseClient) return;
    try {
      const { error } = await supabaseClient
        .from('background_music')
        .insert([newBgm]);
      if (error) throw error;
      alert('BGM Track added successfully!');
      setNewBgm({
        name: '',
        file_path_or_url: '',
        default_volume: 0.12,
        vibe: 'motivational'
      });
      loadAllData();
    } catch (err) {
      alert('Error adding BGM: ' + err.message);
    }
  };

  const handlePlayMusicTrack = (track) => {
    if (currentPlayingTrack?.id === track.id) {
      setIsPlaying(!isPlaying);
    } else {
      setCurrentPlayingTrack(track);
      setIsPlaying(true);
      setCurrentTime(0);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const handleSeek = (e) => {
    const val = Number(e.target.value);
    setCurrentTime(val);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
    }
  };

  const formatTime = (time) => {
    if (isNaN(time)) return '0:00';
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
  };

  const selectExistingStyleToEdit = (style) => {
    setNewStyle({
      style_name: style.style_name,
      font_name: style.font_name,
      font_size: style.font_size,
      text_fore_color: style.text_fore_color,
      text_background_color: style.text_background_color,
      rounded_subtitle_background: style.rounded_subtitle_background,
      stroke_color: style.stroke_color,
      stroke_width: style.stroke_width,
      active_word_color: style.active_word_color,
      subtitle_style: style.subtitle_style || 'classic'
    });
  };

  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!currentMessage.trim()) return;

    const userMsg = currentMessage;
    setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setCurrentMessage('');
    setIsChatLoading(true);

    if (!n8nWebhookUrl) {
      setChatMessages(prev => [...prev, { role: 'agent', text: "Error: Please configure the n8n Jarvis Webhook URL in the Settings tab to allow the AI agent to receive messages." }]);
      setIsChatLoading(false);
      return;
    }

    try {
      const response = await fetch(n8nWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          action: 'chat', 
          message: userMsg,
          supabaseUrl: supabaseUrl,
          supabaseKey: supabaseKey
        })
      });
      if (response.ok) {
        const data = await response.json();
        const agentText = data.output || data.response || JSON.stringify(data);
        setChatMessages(prev => [...prev, { role: 'agent', text: agentText }]);
      } else {
        throw new Error('N8N response code ' + response.status);
      }
    } catch (err) {
      setChatMessages(prev => [...prev, { role: 'agent', text: "Error connecting to Jarvis agent workflow: " + err.message }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  // Aggregated analytics calculation
  const totalViews = analyticsData.reduce((sum, item) => sum + (item.views || 0), 0);
  const totalSubscribers = analyticsData.reduce((sum, item) => sum + (item.subscribers_gained || 0), 0);
  const totalRevenue = analyticsData.reduce((sum, item) => sum + (Number(item.revenue) || 0), 0);
  const averageCtr = analyticsData.length > 0 
    ? (analyticsData.reduce((sum, item) => sum + (Number(item.ctr) || 0), 0) / analyticsData.length).toFixed(2)
    : 0;

  // Chart data formatting
  const chartData = analyticsData.map(item => ({
    date: new Date(item.record_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    Views: item.views,
    Revenue: Number(item.revenue),
    CTR: Number(item.ctr),
    Channel: item.channels?.channel_name || 'Unknown'
  }));

  // CSS Text Shadow generator for Stroke rendering preview
  const generateTextShadow = (color, width) => {
    if (!width || width <= 0) return 'none';
    const c = color || '#000000';
    const w = width;
    return `
      -${w}px -${w}px 0 ${c},  
       ${w}px -${w}px 0 ${c},
      -${w}px  ${w}px 0 ${c},
       ${w}px  ${w}px 0 ${c},
       0px -${w}px 0 ${c},
       0px  ${w}px 0 ${c},
      -${w}px  0px 0 ${c},
       ${w}px  0px 0 ${c}
    `;
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div>
          <div className="brand-section">
            <div className="brand-logo">⚡</div>
            <div className="brand-name">Shorts Factory</div>
          </div>
          
          <nav className="nav-links">
            <a 
              className={`nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
              onClick={() => setActiveTab('analytics')}
            >
              <BarChart3 size={18} />
              Analytics
            </a>
            <a 
              className={`nav-item ${activeTab === 'videos' ? 'active' : ''}`}
              onClick={() => setActiveTab('videos')}
            >
              <Video size={18} />
              Recent Videos
            </a>
            <a 
              className={`nav-item ${activeTab === 'channels' ? 'active' : ''}`}
              onClick={() => setActiveTab('channels')}
            >
              <Tv size={18} />
              Channels
            </a>
            <a 
              className={`nav-item ${activeTab === 'assets' ? 'active' : ''}`}
              onClick={() => setActiveTab('assets')}
            >
              <Palette size={18} />
              Asset Library
            </a>
            <a 
              className={`nav-item ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <MessageSquare size={18} />
              Jarvis AI
            </a>
            <a 
              className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <Settings size={18} />
              Connection Settings
            </a>
          </nav>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: varTextColor(isSupabaseConnected) }}>
          <Plug size={14} />
          {isSupabaseConnected ? 'Connected to Supabase' : 'Disconnected'}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        
        {/* Render Connection settings if not configured */}
        {!isSupabaseConnected && activeTab !== 'settings' && (
          <div className="glass-card" style={{ padding: '40px', textAlign: 'center' }}>
            <AlertTriangle size={48} style={{ color: '#f59e0b', marginBottom: '20px' }} />
            <h2 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '10px' }}>Setup Required</h2>
            <p style={{ color: '#94a3b8', marginBottom: '24px' }}>
              Please configure your Supabase Credentials and n8n Webhook details to unlock your personal Shorts Factory dashboard.
            </p>
            <button className="btn btn-primary" onClick={() => setActiveTab('settings')}>
              Configure Now
            </button>
          </div>
        )}

        {isSupabaseConnected && (
          <>
            {/* Header Section */}
            <div className="header-section">
              <div>
                <h1 className="header-title">
                  {activeTab === 'analytics' && 'Performance Overview'}
                  {activeTab === 'videos' && 'Recent Generations'}
                  {activeTab === 'channels' && 'Channels Configuration'}
                  {activeTab === 'assets' && 'Asset Library'}
                  {activeTab === 'chat' && 'Hermes Chat Assistant'}
                  {activeTab === 'settings' && 'Connection Settings'}
                </h1>
                <p className="header-subtitle">
                  {activeTab === 'analytics' && 'Real-time multi-channel analytics and revenue tracking'}
                  {activeTab === 'videos' && 'Monitor and track output files, rendering states, and YouTube publications'}
                  {activeTab === 'channels' && 'Add and manage niches, schedules, and active channel settings'}
                  {activeTab === 'assets' && 'Design custom subtitle layouts and manage background audio libraries'}
                  {activeTab === 'chat' && 'Conversational access to all logs, video triggers, and metrics'}
                  {activeTab === 'settings' && 'Update and verify your databases, endpoints, and access tokens'}
                </p>
              </div>

              {activeTab !== 'settings' && activeTab !== 'chat' && (
                <button className="btn btn-secondary" onClick={loadAllData} disabled={loading}>
                  <RefreshCw size={16} className={loading ? 'spin-anim' : ''} />
                  Refresh
                </button>
              )}
            </div>

            {/* KPI Cards Grid */}
            {activeTab === 'analytics' && (
              <div className="kpi-grid">
                <div className="glass-card kpi-card">
                  <div className="kpi-icon-box emerald-theme">
                    <Eye size={22} />
                  </div>
                  <div className="kpi-info">
                    <h4>Total Views</h4>
                    <div className="kpi-value">{totalViews.toLocaleString()}</div>
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <div className="kpi-icon-box indigo-theme">
                    <TrendingUp size={22} />
                  </div>
                  <div className="kpi-info">
                    <h4>Subscribers</h4>
                    <div className="kpi-value">+{totalSubscribers.toLocaleString()}</div>
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <div className="kpi-icon-box amber-theme">
                    <DollarSign size={22} />
                  </div>
                  <div className="kpi-info">
                    <h4>Est. Revenue</h4>
                    <div className="kpi-value">${totalRevenue.toFixed(2)}</div>
                  </div>
                </div>

                <div className="glass-card kpi-card">
                  <div className="kpi-icon-box cyan-theme">
                    <Sliders size={22} />
                  </div>
                  <div className="kpi-info">
                    <h4>Avg. CTR</h4>
                    <div className="kpi-value">{averageCtr}%</div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab Body: Analytics */}
            {activeTab === 'analytics' && (
              <div className="glass-card" style={{ height: '420px' }}>
                <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '20px' }}>Historical Traffic & Earning Insights</h3>
                <ResponsiveContainer width="100%" height="85%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip contentStyle={{ background: '#0a0f1e', border: '1px solid rgba(255,255,255,0.1)' }} />
                    <Legend />
                    <Area type="monotone" dataKey="Views" stroke="#6366f1" fillOpacity={1} fill="url(#colorViews)" />
                    <Area type="monotone" dataKey="Revenue" stroke="#f59e0b" fillOpacity={1} fill="url(#colorRevenue)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Tab Body: Recent Videos */}
            {activeTab === 'videos' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
                
                {/* Active Render Jobs Section */}
                {videos.filter(v => v.status === 'rendering' || v.status === 'pending').length > 0 && (
                  <div className="glass-card" style={{ border: '1px solid rgba(245,158,11,0.3)', background: 'rgba(245,158,11,0.02)' }}>
                    <h3 style={{ fontFamily: 'Outfit', color: '#f59e0b', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <RefreshCw size={20} className="spin-anim" />
                      Active Video Render Jobs ({videos.filter(v => v.status === 'rendering' || v.status === 'pending').length})
                    </h3>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                      {videos.filter(v => v.status === 'rendering' || v.status === 'pending').map(video => (
                        <div key={video.id} className="active-job-card" style={{ border: '1px solid rgba(245,158,11,0.2)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: '#818cf8' }}>{video.channels?.channel_name}</span>
                            <span className="pulse-dot" />
                          </div>
                          <h4 style={{ fontSize: '0.95rem', fontWeight: '600', color: 'white', marginBottom: '8px' }}>{video.title}</h4>
                          <p style={{ fontSize: '0.8rem', color: '#cbd5e1', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginBottom: '12px' }}>
                            {video.script}
                          </p>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8' }}>
                            <span>Status: <span style={{ color: '#f59e0b', fontWeight: 'bold' }}>{video.status}</span></span>
                            <span>{new Date(video.created_at).toLocaleTimeString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* History Table */}
                <div className="glass-card">
                  <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '20px' }}>Generation History</h3>
                  <div className="table-container">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Channel</th>
                          <th>Title</th>
                          <th>Status</th>
                          <th>Created At</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {videos.length === 0 ? (
                          <tr>
                            <td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8' }}>No videos generated yet.</td>
                          </tr>
                        ) : (
                          videos.map(video => (
                            <tr key={video.id}>
                              <td style={{ fontWeight: '600' }}>{video.channels?.channel_name}</td>
                              <td>{video.title}</td>
                              <td>
                                <span className={`badge ${
                                  video.status === 'published' ? 'badge-success' : 
                                  video.status === 'rendering' ? 'badge-info' : 
                                  video.status === 'failed' ? 'badge-danger' : 'badge-warning'
                                }`}>
                                  {video.status}
                                </span>
                              </td>
                              <td style={{ color: '#94a3b8' }}>{new Date(video.created_at).toLocaleString()}</td>
                              <td>
                                {video.youtube_video_id ? (
                                  <a 
                                    href={`https://youtube.com/shorts/${video.youtube_video_id}`}
                                    target="_blank" 
                                    rel="noreferrer"
                                    className="btn btn-secondary"
                                    style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                                  >
                                    Watch
                                  </a>
                                ) : (
                                  <span style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No link</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Tab Body: Channels Config */}
            {activeTab === 'channels' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
                {/* Channel List Table */}
                <div className="glass-card">
                  <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '20px' }}>Active Subscribed Channels</h3>
                  <div className="table-container">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Channel Name</th>
                          <th>Handle</th>
                          <th>Niche</th>
                          <th>Schedule</th>
                          <th>N8N Credential ID</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {channels.length === 0 ? (
                          <tr>
                            <td colSpan="6" style={{ textAlign: 'center', color: '#94a3b8' }}>No channels configured. Add one below.</td>
                          </tr>
                        ) : (
                          channels.map(channel => (
                            <tr key={channel.id}>
                              <td style={{ fontWeight: '600' }}>{channel.channel_name}</td>
                              <td>{channel.handle || '@unknown'}</td>
                              <td><span className="badge badge-info">{channel.niche}</span></td>
                              <td><code>{channel.posting_schedule}</code></td>
                              <td><code>{channel.youtube_credentials_id || 'none'}</code></td>
                              <td>
                                <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => handleTriggerClick(channel)}>
                                  <Play size={12} />
                                  Trigger
                                </button>
                                <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: '0.8rem', marginLeft: '8px' }} onClick={() => handleDeleteChannel(channel.id)}>
                                  <Trash2 size={12} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Add Channel Form */}
                <div className="glass-card">
                  <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '24px' }}>Register New Channel</h3>
                  <form onSubmit={handleAddChannel}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
                      <div className="form-group">
                        <label className="form-label">Channel Name</label>
                        <input 
                          type="text" 
                          className="form-input" 
                          required
                          value={newChannel.channel_name}
                          onChange={e => setNewChannel(prev => ({ ...prev, channel_name: e.target.value }))}
                          placeholder="e.g. Daily Fitness Tips"
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Handle</label>
                        <input 
                          type="text" 
                          className="form-input"
                          value={newChannel.handle}
                          onChange={e => setNewChannel(prev => ({ ...prev, handle: e.target.value }))}
                          placeholder="e.g. @dailyfit"
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Niche</label>
                        <input 
                          type="text" 
                          className="form-input"
                          required
                          value={newChannel.niche}
                          onChange={e => setNewChannel(prev => ({ ...prev, niche: e.target.value }))}
                          placeholder="e.g. fitness, wealth, wisdom"
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">Posting Schedule (Cron)</label>
                        <input 
                          type="text" 
                          className="form-input"
                          required
                          value={newChannel.posting_schedule}
                          onChange={e => setNewChannel(prev => ({ ...prev, posting_schedule: e.target.value }))}
                        />
                      </div>

                      <div className="form-group">
                        <label className="form-label">N8N YouTube Credential ID</label>
                        <input 
                          type="text" 
                          className="form-input"
                          value={newChannel.youtube_credentials_id}
                          onChange={e => setNewChannel(prev => ({ ...prev, youtube_credentials_id: e.target.value }))}
                          placeholder="e.g. creds-key-123"
                        />
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ marginTop: '10px' }}>
                      <Plus size={16} />
                      Save Channel Config
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Tab Body: Asset Library */}
            {activeTab === 'assets' && (
              <div>
                {/* Sub Tab Navigation */}
                <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
                  <button 
                    className={`btn ${assetSubTab === 'captions' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setAssetSubTab('captions')}
                    style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}
                  >
                    <Palette size={16} />
                    Captions Designer
                  </button>
                  <button 
                    className={`btn ${assetSubTab === 'music' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setAssetSubTab('music')}
                    style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}
                  >
                    <Music size={16} />
                    Audio Library
                  </button>
                </div>

                {/* Sub Tab Panel: Captions */}
                {assetSubTab === 'captions' && (
                  <div className="asset-editor-grid">
                    {/* Caption Styling Form */}
                    <div className="glass-card">
                      <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '20px' }}>Subtitle Presets & Font Properties</h3>
                      <form onSubmit={handleCreateCaptionStyle}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                          <div className="form-group" style={{ gridColumn: 'span 2' }}>
                            <label className="form-label">Style ID / Name</label>
                            <input 
                              type="text" 
                              className="form-input" 
                              required
                              placeholder="e.g. neon_bold"
                              value={newStyle.style_name}
                              onChange={e => setNewStyle(prev => ({ ...prev, style_name: e.target.value }))}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label">Font Family</label>
                            <select 
                              className="form-input" 
                              value={newStyle.font_name}
                              onChange={e => setNewStyle(prev => ({ ...prev, font_name: e.target.value }))}
                            >
                              <option value="STHeitiMedium.ttc">STHeiti (Default Sans)</option>
                              <option value="Impact.ttf">Impact (Meme Bold)</option>
                              <option value="Arial.ttf">Arial</option>
                            </select>
                          </div>

                          <div className="form-group">
                            <label className="form-label">Font Size (px)</label>
                            <input 
                              type="number" 
                              className="form-input" 
                              value={newStyle.font_size}
                              onChange={e => setNewStyle(prev => ({ ...prev, font_size: Number(e.target.value) }))}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label">Text Color</label>
                            <input 
                              type="color" 
                              className="form-input" 
                              style={{ height: '40px', padding: '2px' }}
                              value={newStyle.text_fore_color}
                              onChange={e => setNewStyle(prev => ({ ...prev, text_fore_color: e.target.value }))}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label">Active Word Highlight</label>
                            <input 
                              type="color" 
                              className="form-input" 
                              style={{ height: '40px', padding: '2px' }}
                              value={newStyle.active_word_color}
                              onChange={e => setNewStyle(prev => ({ ...prev, active_word_color: e.target.value }))}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label">Stroke Outline Color</label>
                            <input 
                              type="color" 
                              className="form-input" 
                              style={{ height: '40px', padding: '2px' }}
                              value={newStyle.stroke_color}
                              onChange={e => setNewStyle(prev => ({ ...prev, stroke_color: e.target.value }))}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label">Stroke Width (px)</label>
                            <input 
                              type="number" 
                              step="0.5"
                              className="form-input" 
                              value={newStyle.stroke_width}
                              onChange={e => setNewStyle(prev => ({ ...prev, stroke_width: Number(e.target.value) }))}
                            />
                          </div>

                          <div className="form-group" style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input 
                              type="checkbox" 
                              id="rounded_bg"
                              checked={newStyle.rounded_subtitle_background}
                              onChange={e => setNewStyle(prev => ({ ...prev, rounded_subtitle_background: e.target.checked }))}
                            />
                            <label htmlFor="rounded_bg" style={{ fontSize: '0.85rem', color: '#cbd5e1', cursor: 'pointer' }}>Rounded background capsule behind active word</label>
                          </div>
                        </div>

                        <button type="submit" className="btn btn-primary" style={{ marginTop: '20px', width: '100%' }}>
                          <Palette size={16} />
                          Save Preset
                        </button>
                      </form>
                    </div>

                    {/* Caption Visualizer Previewer */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                        <h4 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '14px', width: '100%', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Smartphone size={16} style={{ color: '#818cf8' }} />
                          Live Mobile Visual Preview
                        </h4>
                        
                        {/* Smartphone Frame Wrapper */}
                        <div style={{ 
                          width: '200px', 
                          height: '356px', 
                          borderRadius: '24px', 
                          border: '6px solid #1e293b', 
                          position: 'relative',
                          background: 'linear-gradient(to bottom, #111827, #030712)',
                          boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                          overflow: 'hidden'
                        }}>
                          {/* Top notch */}
                          <div style={{ width: '80px', height: '14px', background: '#1e293b', borderBottomLeftRadius: '10px', borderBottomRightRadius: '10px', position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', zIndex: 5 }} />

                          {/* Mock Visual Background Content */}
                          <div style={{ 
                            position: 'absolute', 
                            top: 0, 
                            left: 0, 
                            right: 0, 
                            bottom: 0,
                            backgroundImage: 'radial-gradient(circle, rgba(99,102,241,0.2) 0%, transparent 80%)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            alignItems: 'center',
                            padding: '16px',
                            textAlign: 'center'
                          }}>
                            {/* Visual Content representation */}
                            <div style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '120px' }}>
                              [STOCK MATERIAL]
                            </div>

                            {/* Render Preview Subtitle Box */}
                            <div style={{ 
                              width: '100%', 
                              display: 'flex', 
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              lineHeight: '1.4',
                              fontFamily: newStyle.font_name.toLowerCase().includes('impact') ? 'Impact, sans-serif' : 'system-ui, sans-serif'
                            }}>
                              <span style={{ 
                                fontSize: `${newStyle.font_size / 4.5}px`, 
                                color: newStyle.text_fore_color, 
                                textShadow: generateTextShadow(newStyle.stroke_color, newStyle.stroke_width / 4)
                              }}>
                                This is how 
                              </span>
                              
                              {/* Highlight Active Word Container */}
                              <div style={{ marginTop: '4px', marginBottom: '4px' }}>
                                <span style={{ 
                                  fontSize: `${newStyle.font_size / 4.2}px`, 
                                  fontWeight: 'bold',
                                  color: newStyle.active_word_color,
                                  textShadow: generateTextShadow(newStyle.stroke_color, newStyle.stroke_width / 4),
                                  background: newStyle.rounded_subtitle_background ? newStyle.text_background_color : 'transparent',
                                  borderRadius: newStyle.rounded_subtitle_background ? '6px' : '0',
                                  padding: newStyle.rounded_subtitle_background ? '2px 8px' : '0'
                                }}>
                                  [YOUR]
                                </span>
                              </div>
                              
                              <span style={{ 
                                fontSize: `${newStyle.font_size / 4.5}px`, 
                                color: newStyle.text_fore_color, 
                                textShadow: generateTextShadow(newStyle.stroke_color, newStyle.stroke_width / 4)
                              }}>
                                captions render.
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Saved Styles Table */}
                      <div className="glass-card">
                        <h4 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '14px' }}>Saved Presets Registry</h4>
                        <div className="table-container" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                          <table className="data-table" style={{ fontSize: '0.85rem' }}>
                            <thead>
                              <tr>
                                <th>Preset Name</th>
                                <th>Size</th>
                                <th>Color</th>
                                <th>Highlight</th>
                                <th>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {captionStyles.length === 0 ? (
                                <tr>
                                  <td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8' }}>No styles saved yet.</td>
                                </tr>
                              ) : (
                                captionStyles.map(style => (
                                  <tr key={style.id}>
                                    <td style={{ fontWeight: '600' }}>{style.style_name}</td>
                                    <td>{style.font_size}px</td>
                                    <td>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: style.text_fore_color, border: '1px solid rgba(255,255,255,0.1)' }} />
                                        {style.text_fore_color}
                                      </div>
                                    </td>
                                    <td>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: style.active_word_color, border: '1px solid rgba(255,255,255,0.1)' }} />
                                        {style.active_word_color}
                                      </div>
                                    </td>
                                    <td>
                                      <button 
                                        className="btn btn-secondary" 
                                        style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                                        onClick={() => selectExistingStyleToEdit(style)}
                                      >
                                        Edit
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Sub Tab Panel: Music */}
                {assetSubTab === 'music' && (
                  <div className="asset-editor-grid">
                    {/* BGM Uploader Form */}
                    <div className="glass-card">
                      <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '20px' }}>Register Audio Track</h3>
                      <form onSubmit={handleAddBgmTrack}>
                        <div className="form-group">
                          <label className="form-label">Track Name</label>
                          <input 
                            type="text" 
                            className="form-input" 
                            required
                            placeholder="e.g. Cinematic Epic Orchestral"
                            value={newBgm.name}
                            onChange={e => setNewBgm(prev => ({ ...prev, name: e.target.value }))}
                          />
                        </div>

                        <div className="form-group">
                          <label className="form-label">Audio File Name or Public URL</label>
                          <input 
                            type="text" 
                            className="form-input" 
                            required
                            placeholder="e.g. output004.mp3 OR https://.../music.mp3"
                            value={newBgm.file_path_or_url}
                            onChange={e => setNewBgm(prev => ({ ...prev, file_path_or_url: e.target.value }))}
                          />
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>
                            Paste public storage URLs or use existing pre-baked filenames from your container image.
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                          <div className="form-group">
                            <label className="form-label">Default Volume (0.0 - 1.0)</label>
                            <input 
                              type="number" 
                              step="0.01" 
                              className="form-input" 
                              value={newBgm.default_volume}
                              onChange={e => setNewBgm(prev => ({ ...prev, default_volume: Number(e.target.value) }))}
                            />
                          </div>

                          <div className="form-group">
                            <label className="form-label">Track Vibe</label>
                            <select 
                              className="form-input"
                              value={newBgm.vibe}
                              onChange={e => setNewBgm(prev => ({ ...prev, vibe: e.target.value }))}
                            >
                              <option value="motivational">Motivational</option>
                              <option value="epic">Epic / Cinematic</option>
                              <option value="calm">Calm / Chill</option>
                            </select>
                          </div>
                        </div>

                        <button type="submit" className="btn btn-primary" style={{ marginTop: '20px', width: '100%' }}>
                          <Upload size={16} />
                          Add Track to Library
                        </button>
                      </form>
                    </div>

                    {/* Premium Audio Player Playlist */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
                        <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '16px' }}>Track Playlist Explorer</h3>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto', flexGrow: 1 }}>
                          {bgmTracks.map(track => (
                            <div 
                              key={track.id} 
                              onClick={() => handlePlayMusicTrack(track)}
                              style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyStyle: 'space-between',
                                padding: '12px', 
                                borderRadius: '8px', 
                                background: currentPlayingTrack?.id === track.id ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.02)',
                                border: currentPlayingTrack?.id === track.id ? '1px solid rgba(99,102,241,0.3)' : '1px solid var(--border-color)',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                              }}
                            >
                              {/* Playlist Vibe Icon */}
                              <div style={{ 
                                width: '36px', 
                                height: '36px', 
                                borderRadius: '6px', 
                                background: track.vibe === 'motivational' ? 'rgba(239,68,68,0.1)' : track.vibe === 'epic' ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)',
                                color: track.vibe === 'motivational' ? '#ef4444' : track.vibe === 'epic' ? '#f59e0b' : '#10b981',
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'center',
                                marginRight: '12px'
                              }}>
                                <Music size={16} />
                              </div>

                              <div style={{ flexGrow: 1 }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'white' }}>{track.name}</div>
                                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                  {track.vibe.toUpperCase()} | Default Vol: {track.default_volume}
                                </div>
                              </div>

                              <div>
                                <button 
                                  className="btn btn-secondary" 
                                  style={{ width: '32px', height: '32px', borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePlayMusicTrack(track);
                                  }}
                                >
                                  {currentPlayingTrack?.id === track.id && isPlaying ? <Pause size={14} /> : <Play size={14} />}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Custom Audio Player Controls */}
                      {currentPlayingTrack && (
                        <div className="glass-card" style={{ padding: '16px', background: 'rgba(10,15,30,0.95)', border: '1px solid rgba(99,102,241,0.3)', boxShadow: '0 -10px 25px rgba(0,0,0,0.5)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyStyle: 'space-between', marginBottom: '10px' }}>
                            <div style={{ flexGrow: 1 }}>
                              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: 'white' }}>{currentPlayingTrack.name}</div>
                              <div style={{ fontSize: '0.75rem', color: '#818cf8' }}>{currentPlayingTrack.vibe.toUpperCase()}</div>
                            </div>
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <button 
                                className="btn btn-secondary" 
                                style={{ width: '36px', height: '36px', borderRadius: '50%', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                onClick={() => setIsPlaying(!isPlaying)}
                              >
                                {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                              </button>
                            </div>
                          </div>

                          {/* Seek bar */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem', color: '#94a3b8' }}>
                            <span>{formatTime(currentTime)}</span>
                            <input 
                              type="range" 
                              min="0" 
                              max={duration || 100}
                              value={currentTime}
                              onChange={handleSeek}
                              style={{ flexGrow: 1, accentColor: '#6366f1', height: '4px' }}
                            />
                            <span>{formatTime(duration)}</span>
                          </div>

                          {/* Hidden Audio Ref */}
                          <audio 
                            ref={audioRef} 
                            src={currentPlayingTrack.file_path_or_url.startsWith('http') ? currentPlayingTrack.file_path_or_url : '/songs/' + currentPlayingTrack.file_path_or_url}
                            onTimeUpdate={handleTimeUpdate}
                            onLoadedMetadata={handleLoadedMetadata}
                            onEnded={() => setIsPlaying(false)}
                          />

                          {/* Volume controls */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px', justifyContent: 'flex-end' }}>
                            <button 
                              style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                              onClick={() => setIsMuted(!isMuted)}
                            >
                              {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                            </button>
                            <input 
                              type="range" 
                              min="0" 
                              max="1" 
                              step="0.05"
                              value={isMuted ? 0 : volume}
                              onChange={(e) => {
                                setVolume(Number(e.target.value));
                                setIsMuted(false);
                              }}
                              style={{ width: '80px', accentColor: '#6366f1', height: '4px' }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab Body: Jarvis Chat */}
            {activeTab === 'chat' && (
              <div className="glass-card chat-container">
                <div className="chat-history">
                  {chatMessages.map((msg, index) => (
                    <div key={index} className={`chat-message ${msg.role}`}>
                      <div className={`chat-avatar ${msg.role}`}>
                        {msg.role === 'user' ? 'U' : 'J'}
                      </div>
                      <div className="chat-bubble" dangerouslySetInnerHTML={{ __html: formatMarkdown(msg.text) }} />
                    </div>
                  ))}
                  {isChatLoading && (
                    <div className="chat-message agent">
                      <div className="chat-avatar agent">J</div>
                      <div className="chat-bubble" style={{ color: '#94a3b8' }}>
                        Jarvis is thinking...
                      </div>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>

                <form onSubmit={handleSendChatMessage} className="chat-input-bar">
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Ask Jarvis to trigger a render, summarize weekly revenue, or write a script..."
                    value={currentMessage}
                    onChange={e => setCurrentMessage(e.target.value)}
                    disabled={isChatLoading}
                  />
                  <button type="submit" className="btn btn-primary" disabled={isChatLoading}>
                    <Send size={16} />
                  </button>
                </form>
              </div>
            )}
          </>
        )}

        {/* Tab Body: Settings */}
        {activeTab === 'settings' && (
          <div className="glass-card">
            <h3 style={{ fontFamily: 'Outfit', color: 'white', marginBottom: '24px' }}>System Integrations</h3>
            <form onSubmit={handleSaveSettings}>
              <div className="form-group">
                <label className="form-label">Supabase API URL</label>
                <input 
                  type="text" 
                  className="form-input" 
                  required
                  value={supabaseUrl}
                  onChange={e => setSupabaseUrl(e.target.value)}
                  placeholder="https://yourproject.supabase.co"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Supabase Anon Public API Key</label>
                <input 
                  type="password" 
                  className="form-input" 
                  required
                  value={supabaseKey}
                  onChange={e => setSupabaseKey(e.target.value)}
                  placeholder="eyJhbGciOi..."
                />
              </div>

              <div className="form-group">
                <label className="form-label">N8N Jarvis Webhook URL</label>
                <input 
                  type="text" 
                  className="form-input"
                  value={n8nWebhookUrl}
                  onChange={e => setN8nWebhookUrl(e.target.value)}
                  placeholder="https://n8n.yourdomain.com/webhook/shorts-factory/jarvis-chat"
                />
                <span style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '4px' }}>
                  This webhook routes your chat window messages directly to the n8n AI Chat Agent workflow.
                </span>
              </div>

              <button type="submit" className="btn btn-primary" style={{ marginTop: '10px' }}>
                <CheckCircle size={16} />
                Save & Restart Dashboard
              </button>
            </form>
          </div>
        )}

      </main>

      {/* Manual Trigger Overlay Modal */}
      {showTriggerModal && selectedChannelForRender && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <span className="modal-title">Manual Render: {selectedChannelForRender.channel_name}</span>
              <button className="modal-close" onClick={() => setShowTriggerModal(false)} disabled={isTriggeringRender}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleTriggerRender}>
              <div className="form-group">
                <label className="form-label">Video Script Subject / Topic (Leave empty for AI Trends)</label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="e.g. 3 breathing exercises to calm anxiety"
                  value={renderOverrides.topic}
                  onChange={e => setRenderOverrides(prev => ({ ...prev, topic: e.target.value }))}
                  disabled={isTriggeringRender}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Caption Style Preset</label>
                <select 
                  className="form-input" 
                  value={renderOverrides.caption_style_name}
                  onChange={e => setRenderOverrides(prev => ({ ...prev, caption_style_name: e.target.value }))}
                  disabled={isTriggeringRender}
                >
                  <option value="">Let AI Content Director Choose</option>
                  {captionStyles.map(style => (
                    <option key={style.id} value={style.style_name}>{style.style_name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Background Music (BGM)</label>
                <select 
                  className="form-input" 
                  value={renderOverrides.bgm_name}
                  onChange={e => setRenderOverrides(prev => ({ ...prev, bgm_name: e.target.value }))}
                  disabled={isTriggeringRender}
                >
                  <option value="">Let AI Content Director Choose</option>
                  {bgmTracks.map(track => (
                    <option key={track.id} value={track.name}>{track.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">TTS Voice Profile</label>
                <select 
                  className="form-input" 
                  value={renderOverrides.voice_name}
                  onChange={e => setRenderOverrides(prev => ({ ...prev, voice_name: e.target.value }))}
                  disabled={isTriggeringRender}
                >
                  <option value="">Let AI Content Director Choose</option>
                  <option value="en-US-GuyNeural-Male">Guy Neural (Energetic Male)</option>
                  <option value="en-US-JennyNeural-Female">Jenny Neural (Positive Female)</option>
                  <option value="en-US-ChristopherNeural-Male">Christopher Neural (Deep Cinematic)</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowTriggerModal(false)} disabled={isTriggeringRender}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={isTriggeringRender}>
                  {isTriggeringRender ? <RefreshCw size={16} className="spin-anim" /> : <Play size={16} />}
                  {isTriggeringRender ? 'Triggering...' : 'Start Rendering'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function varTextColor(connected) {
  return connected ? '#10b981' : '#ef4444';
}

function formatMarkdown(text) {
  if (!text) return '';
  
  // Safe HTML escaping
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
    
  // Format bold (**text**)
  escaped = escaped.replace(/\*\frac{m}{s}/g, ''); // Fix formatting edge case
  escaped = escaped.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Format lists (* items)
  const lines = escaped.split('\n');
  let inList = false;
  const processedLines = lines.map(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      const content = trimmed.substring(2);
      if (!inList) {
        inList = true;
        return '<ul style="margin-left: 20px; margin-top: 6px; margin-bottom: 6px; list-style-type: disc;"><li>' + content + '</li>';
      }
      return '<li>' + content + '</li>';
    } else {
      if (inList) {
        inList = false;
        return '</ul>' + line;
      }
      return line;
    }
  });
  
  if (inList) {
    processedLines.push('</ul>');
  }
  
  return processedLines.join('<br />');
}
