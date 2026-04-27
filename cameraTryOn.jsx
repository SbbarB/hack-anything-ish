import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Camera, Upload, RotateCcw, Settings, X } from 'lucide-react';

const ARClothingTryOn = () => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  
  const [isLoading, setIsLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [clothingImage, setClothingImage] = useState(null);
  const [poseData, setPoseData] = useState(null);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState({
    opacity: 0.8,
    scale: 1.0,
    offsetY: 0,
    flipHorizontal: true
  });

  // Initialize camera
  const startCamera = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
      }
    } catch (err) {
      setError('Camera access denied. Please allow camera permissions.');
      console.error('Camera error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Stop camera
  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = videoRef.current.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
      setCameraActive(false);
    }
  }, []);

  // Handle clothing upload
  const handleClothingUpload = (event) => {
    const file = event.target.files[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          setClothingImage({
            element: img,
            width: img.width,
            height: img.height,
            src: e.target.result
          });
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  // Simple pose estimation using body proportions
  const estimatePose = useCallback((video) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    
    // Set canvas size to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    // Draw video frame
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    // Simple body estimation based on video dimensions
    // In a real implementation, you'd use MediaPipe Pose or similar
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    
    return {
      shoulders: {
        left: { x: centerX - 80, y: centerY - 60 },
        right: { x: centerX + 80, y: centerY - 60 },
        center: { x: centerX, y: centerY - 60 }
      },
      torso: {
        top: { x: centerX, y: centerY - 60 },
        bottom: { x: centerX, y: centerY + 120 },
        width: 160,
        height: 180
      },
      confidence: 0.8
    };
  }, []);

  // Render clothing overlay
  const renderClothingOverlay = useCallback(() => {
    if (!clothingImage || !cameraActive || !videoRef.current) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const video = videoRef.current;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw video frame
    if (settings.flipHorizontal) {
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
    
    // Get pose estimation
    const pose = estimatePose(video);
    setPoseData(pose);
    
    if (pose.confidence > 0.5) {
      // Calculate clothing placement
      const torsoWidth = pose.torso.width * settings.scale;
      const torsoHeight = pose.torso.height * settings.scale;
      const torsoX = pose.torso.top.x - torsoWidth / 2;
      const torsoY = pose.torso.top.y + settings.offsetY;
      
      // Draw clothing with opacity
      ctx.save();
      ctx.globalAlpha = settings.opacity;
      
      if (settings.flipHorizontal) {
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(
          clothingImage.element,
          -torsoX - torsoWidth,
          torsoY,
          torsoWidth,
          torsoHeight
        );
        ctx.restore();
      } else {
        ctx.drawImage(
          clothingImage.element,
          torsoX,
          torsoY,
          torsoWidth,
          torsoHeight
        );
      }
      
      ctx.restore();
      
      // Draw pose landmarks for debugging
      ctx.fillStyle = 'rgba(255, 0, 0, 0.8)';
      ctx.beginPath();
      ctx.arc(pose.shoulders.left.x, pose.shoulders.left.y, 4, 0, 2 * Math.PI);
      ctx.arc(pose.shoulders.right.x, pose.shoulders.right.y, 4, 0, 2 * Math.PI);
      ctx.arc(pose.shoulders.center.x, pose.shoulders.center.y, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
  }, [clothingImage, cameraActive, settings, estimatePose]);

  // Animation loop
  useEffect(() => {
    let animationFrame;
    
    if (cameraActive && clothingImage) {
      const animate = () => {
        renderClothingOverlay();
        animationFrame = requestAnimationFrame(animate);
      };
      animate();
    }
    
    return () => {
      if (animationFrame) {
        cancelAnimationFrame(animationFrame);
      }
    };
  }, [cameraActive, clothingImage, renderClothingOverlay]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900 p-4">
      <div className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 w-full max-w-4xl">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">AR Clothing Try-On</h1>
          <p className="text-blue-200">Upload clothing and see how it looks on you in real-time</p>
        </div>

        {error && (
          <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 mb-6 text-red-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Camera View */}
          <div className="lg:col-span-2">
            <div className="bg-black/20 rounded-2xl p-4 h-96 relative overflow-hidden">
              {!cameraActive ? (
                <div className="flex flex-col items-center justify-center h-full text-white">
                  <Camera className="w-16 h-16 mb-4 opacity-50" />
                  <p className="text-lg mb-4">Camera Preview</p>
                  <button
                    onClick={startCamera}
                    disabled={isLoading}
                    className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium transition-colors flex items-center gap-2"
                  >
                    {isLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                        Starting Camera...
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        Start Camera
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 w-full h-full object-cover rounded-lg"
                    style={{ display: 'none' }}
                  />
                  <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full object-cover rounded-lg"
                  />
                  <button
                    onClick={stopCamera}
                    className="absolute top-4 right-4 bg-red-600 hover:bg-red-700 text-white p-2 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Controls Panel */}
          <div className="space-y-6">
            {/* Upload Clothing */}
            <div className="bg-white/5 rounded-xl p-4">
              <h3 className="text-white font-medium mb-3 flex items-center gap-2">
                <Upload className="w-4 h-4" />
                Upload Clothing
              </h3>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleClothingUpload}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-3 rounded-lg font-medium transition-colors"
              >
                Choose Image
              </button>
              {clothingImage && (
                <div className="mt-3">
                  <img
                    src={clothingImage.src}
                    alt="Selected clothing"
                    className="w-full h-24 object-cover rounded-lg"
                  />
                </div>
              )}
            </div>

            {/* Settings */}
            <div className="bg-white/5 rounded-xl p-4">
              <h3 className="text-white font-medium mb-3 flex items-center gap-2">
                <Settings className="w-4 h-4" />
                Adjustment Settings
              </h3>
              
              <div className="space-y-3">
                <div>
                  <label className="block text-sm text-blue-200 mb-1">Opacity</label>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.1"
                    value={settings.opacity}
                    onChange={(e) => setSettings(prev => ({ ...prev, opacity: parseFloat(e.target.value) }))}
                    className="w-full"
                  />
                  <span className="text-xs text-blue-300">{Math.round(settings.opacity * 100)}%</span>
                </div>

                <div>
                  <label className="block text-sm text-blue-200 mb-1">Scale</label>
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.1"
                    value={settings.scale}
                    onChange={(e) => setSettings(prev => ({ ...prev, scale: parseFloat(e.target.value) }))}
                    className="w-full"
                  />
                  <span className="text-xs text-blue-300">{settings.scale}x</span>
                </div>

                <div>
                  <label className="block text-sm text-blue-200 mb-1">Vertical Offset</label>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    step="5"
                    value={settings.offsetY}
                    onChange={(e) => setSettings(prev => ({ ...prev, offsetY: parseInt(e.target.value) }))}
                    className="w-full"
                  />
                  <span className="text-xs text-blue-300">{settings.offsetY}px</span>
                </div>

                <div className="flex items-center justify-between">
                  <label className="text-sm text-blue-200">Mirror View</label>
                  <button
                    onClick={() => setSettings(prev => ({ ...prev, flipHorizontal: !prev.flipHorizontal }))}
                    className={`w-12 h-6 rounded-full transition-colors ${
                      settings.flipHorizontal ? 'bg-blue-600' : 'bg-gray-600'
                    }`}
                  >
                    <div className={`w-5 h-5 bg-white rounded-full transition-transform ${
                      settings.flipHorizontal ? 'translate-x-6' : 'translate-x-0.5'
                    }`} />
                  </button>
                </div>

                <button
                  onClick={() => setSettings({
                    opacity: 0.8,
                    scale: 1.0,
                    offsetY: 0,
                    flipHorizontal: true
                  })}
                  className="w-full bg-gray-600 hover:bg-gray-700 text-white px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Settings
                </button>
              </div>
            </div>

            {/* Status */}
            {poseData && (
              <div className="bg-white/5 rounded-xl p-4">
                <h3 className="text-white font-medium mb-2">Detection Status</h3>
                <div className="text-sm text-blue-200">
                  <div className="flex justify-between">
                    <span>Pose Confidence:</span>
                    <span className={poseData.confidence > 0.5 ? 'text-green-400' : 'text-red-400'}>
                      {Math.round(poseData.confidence * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 text-center text-blue-300 text-sm">
          <p>• Upload a clothing image and adjust settings for the best fit</p>
          <p>• Stand in good lighting for better pose detection</p>
          <p>• This demo uses simplified pose estimation - real AR would use advanced ML models</p>
        </div>
      </div>
    </div>
  );
};

export default ARClothingTryOn;