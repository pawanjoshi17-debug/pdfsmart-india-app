import React from 'react';
import {
  Combine,
  ContactRound,
  CreditCard,
  EyeOff,
  FileSearch,
  FileText,
  Highlighter,
  ImagePlus,
  Images,
  LayoutGrid,
  Lock,
  Minimize2,
  PenTool,
  ScanLine,
  Scissors,
  Stamp,
  Unlock,
} from 'lucide-react';

interface ToolIconProps {
  name: string;
  className?: string;
}

export const ToolIcon: React.FC<ToolIconProps> = ({name, className = 'w-5 h-5'}) => {
  switch (name) {
    case 'ImagePlus':
      return <ImagePlus className={className} />;
    case 'Images':
      return <Images className={className} />;
    case 'Combine':
      return <Combine className={className} />;
    case 'Scissors':
      return <Scissors className={className} />;
    case 'Minimize2':
      return <Minimize2 className={className} />;
    case 'ScanLine':
      return <ScanLine className={className} />;
    case 'FileSearch':
      return <FileSearch className={className} />;
    case 'LayoutGrid':
      return <LayoutGrid className={className} />;
    case 'Highlighter':
      return <Highlighter className={className} />;
    case 'Stamp':
      return <Stamp className={className} />;
    case 'PenTool':
      return <PenTool className={className} />;
    case 'Lock':
      return <Lock className={className} />;
    case 'Unlock':
      return <Unlock className={className} />;
    case 'ContactRound':
      return <ContactRound className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'EyeOff':
      return <EyeOff className={className} />;
    default:
      return <FileText className={className} />;
  }
};
