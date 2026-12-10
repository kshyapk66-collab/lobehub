'use client';

import { useTranslation } from 'react-i18next';

import SettingHeader from '@/features/Settings/features/SettingHeader';

import FourLEKeysForm from './features/FourLEKeysForm';

const Page = ({ showSettingHeader = true }: { showSettingHeader?: boolean }) => {
  const { t } = useTranslation('setting');
  return (
    <>
      {showSettingHeader && <SettingHeader title={t('tab.fourleKeys')} />}
      <FourLEKeysForm />
    </>
  );
};

export default Page;
