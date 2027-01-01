import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/auth-store';
import { API_BASE_URL } from '@/lib/api-base';
import { Play, RefreshCw } from 'lucide-react';

export default function CrmFranchiseTrainingVideos() {
  const { staffToken } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'training' | 'youtube'>('training');
  const [trainingVideos, setTrainingVideos] = useState<any[]>([]);
  const [youtubeVideos, setYoutubeVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab === 'training' && trainingVideos.length === 0) {
      fetchTrainingVideos();
    } else if (activeTab === 'youtube' && youtubeVideos.length === 0) {
      fetchYoutubeVideos();
    }
  }, [activeTab]);

  const fetchTrainingVideos = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/training-videos`, {
        headers: {
          Authorization: `Bearer ${staffToken}`,
        },
      });
      const data = await response.json();
      if (data.success) {
        setTrainingVideos(data.items || []);
      }
    } catch (err) {
      setError('Failed to load training videos');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchYoutubeVideos = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/v1/crm/youtube-videos`, {
        headers: {
          Authorization: `Bearer ${staffToken}`,
        },
      });
      const data = await response.json();
      if (data.success) {
        setYoutubeVideos(data.items || []);
      }
    } catch (err) {
      setError('Failed to load YouTube videos');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getVideoEmbedUrl = (url: string) => {
    // Convert Google Drive preview URL to embed URL
    if (url.includes('drive.google.com')) {
      const match = url.match(/\/d\/([^/]+)/);
      if (match) {
        return `https://drive.google.com/file/d/${match[1]}/preview`;
      }
    }
    return url;
  };

  const renderVideoCard = (video: any, type: 'training' | 'youtube') => {
    const title = type === 'training' ? video.title : video.snippet?.title || 'No Title';
    const description =
      type === 'training'
        ? video.description
        : (video.snippet?.description || '').substring(0, 120);
    const videoUrl = type === 'training' ? video.videoUrl : null;
    const videoId = type === 'youtube' ? video.id?.videoId || video.id : null;

    return (
      <div
        key={type === 'training' ? video.videoUrl : videoId}
        className="bg-white rounded-xl border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow"
      >
        <div className="aspect-video bg-slate-900">
          {type === 'training' && videoUrl ? (
            <iframe
              src={getVideoEmbedUrl(videoUrl)}
              className="w-full h-full"
              allow="autoplay"
              allowFullScreen
              title={title}
            />
          ) : type === 'youtube' && videoId ? (
            <iframe
              src={`https://www.youtube.com/embed/${videoId}`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              title={title}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400">
              <Play className="w-12 h-12" />
            </div>
          )}
        </div>
        <div className="p-4">
          <h3 className="font-semibold text-slate-900 mb-2 line-clamp-2">{title}</h3>
          <p className="text-sm text-slate-600 line-clamp-2">{description}...</p>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Training & Videos</h1>
          <p className="text-sm text-slate-500 mt-1">Watch training videos and YouTube content</p>
        </div>
        <button
          onClick={() => {
            if (activeTab === 'training') fetchTrainingVideos();
            else fetchYoutubeVideos();
          }}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-700"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('training')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'training'
              ? 'border-[#1B365D] text-[#1B365D]'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          Training Videos
        </button>
        <button
          onClick={() => setActiveTab('youtube')}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
            activeTab === 'youtube'
              ? 'border-[#1B365D] text-[#1B365D]'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          YouTube Videos
        </button>
      </div>

      {/* Content */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-800 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-slate-500">Loading videos...</div>
        </div>
      ) : activeTab === 'training' ? (
        trainingVideos.length === 0 ? (
          <div className="text-center py-12 text-slate-500">No training videos available</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trainingVideos.map((video) => renderVideoCard(video, 'training'))}
          </div>
        )
      ) : youtubeVideos.length === 0 ? (
        <div className="text-center py-12 text-slate-500">No YouTube videos available</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {youtubeVideos.map((video) => renderVideoCard(video, 'youtube'))}
        </div>
      )}
    </div>
  );
}
