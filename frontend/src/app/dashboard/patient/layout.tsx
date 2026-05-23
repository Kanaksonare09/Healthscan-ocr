'use client';

import { ReactNode, useState } from 'react';
import AskAIPanel from '@/components/patient/AskAIPanel';

export default function PatientLayout({ children }: { children: ReactNode }) {
    const [showAskAI, setShowAskAI] = useState(false);

    return (
        <>
            {children}
            
            {/* Global Chatbot FAB */}
            {!showAskAI && (
                <button
                    onClick={() => setShowAskAI(true)}
                    className="fixed bottom-8 right-8 w-16 h-16 bg-[#4F6F6F] rounded-full shadow-2xl shadow-[#4F6F6F]/40 flex items-center justify-center text-white hover:bg-[#2C3E3E] hover:scale-105 transition-all z-40 group"
                    title="Ask AI about all your reports"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="group-hover:animate-pulse">
                        <path d="m3 21 1.9-5.7a8.5 8.5 0 1 1 3.8 3.8z" />
                    </svg>
                </button>
            )}

            {showAskAI && (
                <AskAIPanel
                    reportId={''} // Empty to trigger "all reports" backend logic
                    reportName="All Medical Reports"
                    onClose={() => setShowAskAI(false)}
                />
            )}
        </>
    );
}
