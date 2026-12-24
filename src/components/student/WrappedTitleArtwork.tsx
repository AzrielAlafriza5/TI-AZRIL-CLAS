import { useId, useMemo } from 'react';
import {
  buildFamiliarAnimalSvgString,
  buildTitleStampSvgString,
} from '../../lib/wrappedTitleSvg.ts';
import type { WrappedTitleId } from '../../types/index.ts';

interface TitleStampProps {
  titleId: WrappedTitleId;
  topText: string;
  bottomText: string;
  className?: string;
}

export function TitleStampArtwork({
  titleId,
  topText,
  bottomText,
  className = 'w-32 h-32 tablet:w-40 tablet:h-40',
}: TitleStampProps) {
  const uid = useId().replace(/:/g, '');
  const src = useMemo(() => {
    const svg = buildTitleStampSvgString(titleId, topText, bottomText, uid);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [titleId, topText, bottomText, uid]);

  return (
    <img
      src={src}
      alt={`Cap gelar ${topText}`}
      draggable={false}
      className={`select-none ${className}`}
    />
  );
}

interface FamiliarAnimalProps {
  titleId: WrappedTitleId;
  familiarName: string;
  className?: string;
}

export function FamiliarAnimalArtwork({
  titleId,
  familiarName,
  className = 'w-40 h-32 tablet:w-48 tablet:h-36',
}: FamiliarAnimalProps) {
  const src = useMemo(() => {
    const svg = buildFamiliarAnimalSvgString(titleId);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [titleId]);

  return (
    <img
      src={src}
      alt={`Ilustrasi hewan familiar ${familiarName}`}
      draggable={false}
      className={`select-none ${className}`}
    />
  );
}
