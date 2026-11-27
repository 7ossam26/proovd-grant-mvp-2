import './upload-skeleton.css';

export type UploadProgress = { filename: string; phase: 'preparing' | 'uploading' | 'checking' };

const labels = {
  preparing: 'Preparing your file…',
  uploading: 'Uploading your file…',
  checking: 'Received. Checking your file…',
};

export function UploadSkeleton({ progress }: { progress: UploadProgress }) {
  return <span className="ff-upload-progress" role="status" aria-live="polite" aria-atomic="true">
    <span className="ff-upload-progress__preview" aria-hidden="true">
      <span className="ff-upload-progress__image" />
      <span className="ff-upload-progress__line" />
      <span className="ff-upload-progress__line ff-upload-progress__line--short" />
    </span>
    <span className="ff-upload-progress__label">{labels[progress.phase]}</span>
    <span className="ff-upload-progress__filename">{progress.filename}</span>
  </span>;
}
