import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Download, Link as LinkIcon, Youtube, Music, Video, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const API_BASE = 'http://localhost:8000';

function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [videoInfo, setVideoInfo] = useState(null);
  const [error, setError] = useState('');
  const [taskId, setTaskId] = useState(null);
  const [downloadProgress, setDownloadProgress] = useState(null);
  const [selectedFormat, setSelectedFormat] = useState(null);

  const [downloadMode, setDownloadMode] = useState('video'); // 'video' or 'audio'

  const fetchInfo = async () => {
    if (!url) return;
    setLoading(true);
    setError('');
    setVideoInfo(null);
    setDownloadProgress(null);
    setTaskId(null);
    try {
      const response = await axios.post(`${API_BASE}/info`, { url });
      setVideoInfo(response.data);
      // Auto-select best format for the current mode
      updateSelectedFormat(response.data, downloadMode);
    } catch (err) {
      setError('Não foi possível obter informações do vídeo. Verifique a URL.');
    } finally {
      setLoading(false);
    }
  };

  const updateSelectedFormat = (info, mode) => {
    if (!info?.formats) return;
    const filtered = mode === 'video' 
      ? info.formats.filter(f => f.vcodec !== 'none')
      : info.formats.filter(f => f.vcodec === 'none' && f.acodec !== 'none');
    
    if (filtered.length > 0) {
      setSelectedFormat(mode === 'video' ? filtered[0] : filtered[0]);
    }
  };

  useEffect(() => {
    if (videoInfo) updateSelectedFormat(videoInfo, downloadMode);
  }, [downloadMode]);

  const startDownload = async () => {
    if (!videoInfo || !selectedFormat) return;
    setError('');
    try {
      const response = await axios.post(`${API_BASE}/download`, {
        url: url,
        format_id: selectedFormat.format_id,
        is_audio: downloadMode === 'audio'
      });
      setTaskId(response.data.task_id);
    } catch (err) {
      setError('Erro ao iniciar o download.');
    }
  };

  // ... (taskId effect remains basically the same)

  const getFilteredFormats = () => {
    if (!videoInfo?.formats) return [];
    if (downloadMode === 'video') {
      // Best MP4 video formats
      return [...videoInfo.formats]
        .filter(f => f.vcodec !== 'none' && f.ext === 'mp4')
        .sort((a, b) => (b.height || 0) - (a.height || 0))
        .slice(0, 10);
    } else {
      // Best audio formats (will be converted to MP3)
      return [...videoInfo.formats]
        .filter(f => f.vcodec === 'none')
        .sort((a, b) => (b.abr || 0) - (a.abr || 0))
        .slice(0, 10);
    }
  };

  const sortedFormats = getFilteredFormats();

  return (
    <div className="container">
      <div className="header">
        <h1>TubeDown</h1>
        <p>Seu downloader de vídeo e áudio premium</p>
      </div>

      <main className="glass-card">
        <div className="input-group">
          <input 
            type="text" 
            placeholder="Cole seu link aqui (YouTube, Vimeo, etc.)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && fetchInfo()}
          />
          <button onClick={fetchInfo} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : <LinkIcon size={20} />}
            {loading ? 'Buscar' : 'Buscar'}
          </button>
        </div>

        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="error-message"
              style={{ color: 'var(--error-color)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <AlertCircle size={18} /> {error}
            </motion.div>
          )}

          {videoInfo && !taskId && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="video-info"
            >
              <div className="video-meta">
                <img src={videoInfo.thumbnail} alt="Thumbnail" className="thumbnail" />
                <div className="meta-content">
                  <h2>{videoInfo.title}</h2>
                  <p className="uploader">Por {videoInfo.uploader}</p>
                </div>
              </div>

              <div className="mode-tabs">
                <button 
                  className={`tab ${downloadMode === 'video' ? 'active' : ''}`}
                  onClick={() => setDownloadMode('video')}
                >
                  <Video size={18} /> Vídeo (MP4)
                </button>
                <button 
                  className={`tab ${downloadMode === 'audio' ? 'active' : ''}`}
                  onClick={() => setDownloadMode('audio')}
                >
                  <Music size={18} /> Áudio (MP3)
                </button>
              </div>

              <h3>Qualidade disponível</h3>
              <div className="format-grid">
                {sortedFormats.length > 0 ? sortedFormats.map((format) => (
                  <div 
                    key={format.format_id}
                    className={`format-card ${selectedFormat?.format_id === format.format_id ? 'selected' : ''}`}
                    onClick={() => setSelectedFormat(format)}
                  >
                    <div style={{ fontWeight: '600' }}>
                      {downloadMode === 'video' ? (format.format_note || `${format.height}p`) : `${Math.round(format.abr || 0)}kbps`}
                    </div>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                      {downloadMode === 'video' ? format.ext.toUpperCase() : 'MP3'}
                    </div>
                  </div>
                )) : (
                  <p style={{ gridColumn: '1/-1', opacity: 0.5 }}>Nenhum formato MP4 compatível encontrado.</p>
                )}
              </div>

              <button 
                onClick={startDownload} 
                className="download-btn" 
                style={{ width: '100%', fontSize: '1.2rem', padding: '1.2rem' }}
                disabled={!selectedFormat}
              >
                <Download /> {downloadMode === 'video' ? 'Baixar Vídeo' : 'Baixar Áudio'}
              </button>
            </motion.div>
          )}

          {(downloadProgress || taskId) && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="progress-wrapper"
              style={{ marginTop: '2rem' }}
            >
              <h3>{downloadProgress?.status === 'finished' ? 'Concluído!' : 'Baixando...'}</h3>
              <div className="progress-container">
                <div 
                  className="progress-bar" 
                  style={{ width: `${parseFloat(downloadProgress?.percentage || 0)}%` }}
                ></div>
              </div>
              <div className="status-text">
                <span>{downloadProgress?.percentage || '0'}%</span>
                <span>{downloadProgress?.speed || ''}</span>
              </div>
              
              {downloadProgress?.status === 'finished' && (
                <div style={{ marginTop: '1rem', color: 'var(--success-color)', display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                  <CheckCircle2 /> Download completo! Verifique a pasta downloads.
                </div>
              )}

              {downloadProgress?.status === 'error' && (
                <div style={{ marginTop: '1rem', color: 'var(--error-color)', display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                  <AlertCircle /> Erro: {downloadProgress.message}
                </div>
              )}

              {downloadProgress?.status === 'finished' && (
                <button 
                  onClick={() => {setTaskId(null); setDownloadProgress(null);}}
                  style={{ marginTop: '1rem', width: '100%', background: 'rgba(255,255,255,0.05)' }}
                >
                  Baixar outro
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer style={{ textAlign: 'center', marginTop: '3rem', opacity: 0.5, fontSize: '0.9rem' }}>
        Built with yt-dlp & React
      </footer>
    </div>
  );
}

export default App;
