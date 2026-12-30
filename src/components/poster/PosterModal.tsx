import { useEffect, useRef } from "react";
import { Button, Modal, Notification } from "animal-island-ui";
import { drawPoster, type PosterModel } from "./drawPoster";

interface PosterModalProps {
  open: boolean;
  model: PosterModel;
  onClose: () => void;
}

export default function PosterModal({ open, model, onClose }: PosterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    // 等字体加载完成再绘制，避免数字回退成默认字体
    document.fonts.ready.then(() => {
      if (alive && canvasRef.current) drawPoster(canvasRef.current, model);
    });
    return () => {
      alive = false;
    };
  }, [open, model]);

  const toBlob = () =>
    new Promise<Blob | null>((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(null);
        return;
      }
      canvas.toBlob(resolve, "image/png");
    });

  const download = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${model.data.gameName}-战绩海报.png`;
    link.click();
    URL.revokeObjectURL(url);
    Notification.success("海报已开始下载");
  };

  const copy = async () => {
    if (!navigator.clipboard?.write) {
      Notification.warning("当前浏览器不支持复制，请下载海报");
      return;
    }
    const blob = await toBlob();
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      Notification.success("海报已复制到剪贴板");
    } catch {
      Notification.error("复制失败，请使用下载海报");
    }
  };

  return (
    <Modal
      open={open}
      title="海克斯大乱斗战绩海报"
      width={560}
      typewriter={false}
      onClose={onClose}
      footer={
        <>
          <Button onClick={copy}>复制图片</Button>
          <Button type="primary" onClick={download}>
            下载海报
          </Button>
        </>
      }
    >
      <div className="poster-body">
        <p className="poster-tip">可保存为图片分享给朋友</p>
        <div className="poster-stage">
          <canvas ref={canvasRef} width={1080} height={1240} />
        </div>
      </div>
    </Modal>
  );
}
