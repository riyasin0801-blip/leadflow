import React, { useEffect, useState } from 'react';
import { type UserProfile, getClientIp } from '../db/base44BaaS';

interface WatermarkProps {
  user: UserProfile;
}

export const Watermark: React.FC<WatermarkProps> = ({ user }) => {
  const [ip, setIp] = useState<string>('Loading IP...');
  const [timestamp, setTimestamp] = useState<string>(new Date().toLocaleString());

  useEffect(() => {
    // Fetch client IP
    getClientIp().then(fetchedIp => setIp(fetchedIp));

    // Update timestamp every 60s
    const interval = setInterval(() => {
      setTimestamp(new Date().toLocaleString());
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  // Format of watermark: [User Full Name] | [Employee ID] | [IP Address] | [Live Timestamp]
  const watermarkText = `${user.full_name} | ${user.employee_id} | ${ip} | ${timestamp}`;

  // Generate grid items to fill screen
  const gridItems = Array.from({ length: 24 });

  return (
    <div className="watermark-container">
      {gridItems.map((_, i) => (
        <div key={i} className="watermark-text">
          {watermarkText}
        </div>
      ))}
    </div>
  );
};
