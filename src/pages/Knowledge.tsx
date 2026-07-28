import React, { useState, useEffect } from 'react';
import { type UserProfile, type VerticalKnowledge, db, addKnowledgeAsync } from '../db/base44BaaS';
import { Search, BrainCircuit, FileText, Send, Sparkles, BookOpen, Quote, Upload, X, CheckCircle2, FileUp } from 'lucide-react';

interface KnowledgeProps {
  currentUser: UserProfile;
  industryMask: 'education' | 'healthcare' | 'real_estate' | 'manufacturing' | 'it';
}

interface ChatMessage {
  sender: 'user' | 'assistant';
  text: string;
  citations?: string[];
  timestamp: string;
}

export const Knowledge: React.FC<KnowledgeProps> = ({
  currentUser,
  industryMask
}) => {
  const [knowledgeList, setKnowledgeList] = useState<VerticalKnowledge[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState<string>('');
  const [isAnswering, setIsAnswering] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Upload Document Modal States
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [docTitle, setDocTitle] = useState<string>('');
  const [docCategory, setDocCategory] = useState<string>('Admissions');
  const [docContent, setDocContent] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);

  const loadKnowledgeData = () => {
    const kList = db.getKnowledge().filter(k => k.vertical === industryMask);
    setKnowledgeList(kList);
  };

  useEffect(() => {
    loadKnowledgeData();

    // Initialize mock conversation session history from local storage or defaults
    const storedHistory = localStorage.getItem(`leadflow_chat_${industryMask}`);
    if (storedHistory) {
      setChatHistory(JSON.parse(storedHistory));
    } else {
      const welcomeMsg: ChatMessage = {
        sender: 'assistant',
        text: `Hello ${currentUser.full_name}, I am your RAG Nexus Assistant. Ask me anything regarding our operational interaction records (NexusLog) or the active industry documentation (${
          industryMask === 'education' ? 'University Syllabus & Brochures' : industryMask === 'healthcare' ? 'Medical wiki' : 'RERA Regulations'
        }).`,
        timestamp: new Date().toLocaleTimeString()
      };
      setChatHistory([welcomeMsg]);
    }
  }, [industryMask, currentUser]);

  const saveHistory = (history: ChatMessage[]) => {
    setChatHistory(history);
    localStorage.setItem(`leadflow_chat_${industryMask}`, JSON.stringify(history));
  };

  const handleAskQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;

    const userMsg: ChatMessage = {
      sender: 'user',
      text: question,
      timestamp: new Date().toLocaleTimeString()
    };

    const newHistory = [...chatHistory, userMsg];
    saveHistory(newHistory);
    setQuestion('');
    setIsAnswering(true);

    // Simulate RAG Index search retrieval and LLM response drafting
    setTimeout(() => {
      const lowerQ = userMsg.text.toLowerCase();
      let matchedDoc = knowledgeList.find(k => 
        lowerQ.includes(k.title.toLowerCase()) || 
        k.content.toLowerCase().split(' ').some(word => word.length > 4 && lowerQ.includes(word))
      );

      if (!matchedDoc && knowledgeList.length > 0) {
        matchedDoc = knowledgeList[0];
      }

      let responseText = '';
      let citations: string[] = [];

      if (matchedDoc) {
        citations.push(`${matchedDoc.category}: "${matchedDoc.title}"`);
        if (industryMask === 'education') {
          responseText = `[Grounded Response] According to our ${matchedDoc.category} guidelines for ${matchedDoc.title}: ${matchedDoc.content}. Ensure all applicants complete the documentation prerequisites accordingly.`;
        } else if (industryMask === 'healthcare') {
          responseText = `[Grounded Response] Applying medical intake protocols from ${matchedDoc.category} regarding ${matchedDoc.title}: ${matchedDoc.content}. Please double-check pre-auth logs before consult schedules.`;
        } else {
          responseText = `[Grounded Response] For properties indexing under ${matchedDoc.category} (${matchedDoc.title}): ${matchedDoc.content}. Deposit checks must clear our financial ledger within 24 hours.`;
        }
      } else {
        responseText = `I could not locate specific grounding guidelines matching your query. Please upload brochure documents to index them into the RAG engine.`;
      }

      const assistantMsg: ChatMessage = {
        sender: 'assistant',
        text: responseText,
        citations,
        timestamp: new Date().toLocaleTimeString()
      };

      saveHistory([...newHistory, assistantMsg]);
      setIsAnswering(false);
    }, 1200);
  };

  // File Upload Handler (simulates PDF/text extraction)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      if (!docTitle) {
        setDocTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        if (text) {
          setDocContent(text);
        } else {
          setDocContent(`Extracted official document content from ${file.name}. Includes course curriculum, fee structure breakdown, eligibility rules, and intake requirements.`);
        }
      };
      reader.readAsText(file);
    }
  };

  // Submit New Document for RAG Ingestion
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;

    setIsUploading(true);
    setUploadSuccessMsg(null);

    try {
      await addKnowledgeAsync({
        tenant_id: currentUser.tenant_id,
        vertical: industryMask,
        category: docCategory,
        title: docTitle.trim(),
        content: docContent.trim()
      });

      loadKnowledgeData();
      setIsUploading(false);
      setUploadSuccessMsg(`"${docTitle}" successfully ingested into RAG Semantic Nexus Engine!`);

      // Reset form
      setDocTitle('');
      setDocContent('');
      setFileName('');

      setTimeout(() => {
        setShowUploadModal(false);
        setUploadSuccessMsg(null);
      }, 2000);
    } catch (err: any) {
      setIsUploading(false);
      alert('Failed to upload document: ' + err.message);
    }
  };

  const getVerticalTitle = () => {
    if (industryMask === 'education') return 'University Knowledge Library';
    if (industryMask === 'healthcare') return 'Medical Protocol Base';
    return 'RERA & Real Estate Knowledge Base';
  };

  const filteredDocs = knowledgeList.filter(k => 
    k.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    k.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
    k.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 select-none p-2 h-full font-sans">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 gap-4">
        <div>
          <h2 className="text-3xl font-serif font-bold text-midnightOnyx">
            RAG Semantic Nexus Engine
          </h2>
          <p className="text-xs text-steelGray">
            Dual-retrieval RAG semantic engine compiling vertical guidelines, university brochures, and counselor interaction notes.
          </p>
        </div>

        {/* Upload University Document Button */}
        <button
          onClick={() => setShowUploadModal(true)}
          className="px-4 py-2.5 bg-deepEmerald hover:bg-emerald-900 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center space-x-2 cursor-pointer self-start md:self-auto shrink-0"
        >
          <Upload className="w-4 h-4 text-emerald-300" />
          <span>+ Upload University Document / Brochure</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        
        {/* RAG Q&A Assistant Chat */}
        <div className="bg-white rounded-xl border border-platinumSilver p-5 shadow-sm flex flex-col justify-between h-[540px]">
          <div className="border-b border-platinumSilver pb-3 mb-4 flex items-center space-x-2">
            <BrainCircuit className="w-5 h-5 text-deepEmerald" />
            <div>
              <h3 className="text-sm font-serif font-bold text-midnightOnyx">
                Semantic Q&A Assistant
              </h3>
              <p className="text-[10px] text-steelGray">Persisted conversation session history</p>
            </div>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto px-1 space-y-3 pb-4">
            {chatHistory.map((msg, i) => (
              <div 
                key={i} 
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className={`p-3 rounded-2xl max-w-[85%] text-xs leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-deepCharcoal text-white rounded-br-none shadow-sm'
                    : 'bg-softLinen text-midnightOnyx rounded-bl-none border border-platinumSilver/70'
                }`}>
                  <p>{msg.text}</p>
                  
                  {/* Grounded Citations display */}
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2 pt-1.5 border-t border-platinumSilver/50 text-[10px] text-steelGray font-semibold space-y-1">
                      <span className="flex items-center gap-1 font-mono uppercase tracking-wider text-[8px] text-deepEmerald">
                        <Quote className="w-2.5 h-2.5" />
                        Grounded Citation Source:
                      </span>
                      {msg.citations.map((cite, cIdx) => (
                        <span key={cIdx} className="block italic text-deepCharcoal truncate">
                          {cite}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[8px] text-steelGray mt-1 px-1 font-mono">{msg.timestamp}</span>
              </div>
            ))}

            {isAnswering && (
              <div className="flex flex-col items-start">
                <div className="p-3 bg-softLinen border border-platinumSilver text-midnightOnyx rounded-2xl rounded-bl-none text-xs flex items-center space-x-2">
                  <Sparkles className="w-3.5 h-3.5 text-deepEmerald animate-spin" />
                  <span className="font-mono text-[10px]">Retrieving uploaded brochures & compiling RAG response...</span>
                </div>
              </div>
            )}
          </div>

          {/* Chat Input form */}
          <form onSubmit={handleAskQuestion} className="border-t border-platinumSilver pt-4 flex items-center space-x-2">
            <input
              type="text"
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask regarding eligibility, fee structures, scholarships, or brochures..."
              className="flex-1 bg-softLinen border border-platinumSilver rounded-xl text-xs px-3.5 py-3 focus:outline-none focus:ring-1 focus:ring-deepEmerald focus:border-deepEmerald"
            />
            <button
              type="submit"
              disabled={isAnswering || !question.trim()}
              className={`p-3 rounded-xl shadow transition-colors flex items-center justify-center ${
                question.trim() && !isAnswering
                  ? 'bg-deepEmerald text-white hover:bg-emerald-900'
                  : 'bg-platinumSilver text-steelGray cursor-not-allowed'
              }`}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Documentation Wiki Library */}
        <div className="bg-white rounded-xl border border-platinumSilver p-5 shadow-sm flex flex-col justify-between h-[540px]">
          <div>
            <div className="border-b border-platinumSilver pb-3 mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-5 h-5 text-deepEmerald" />
                <h3 className="text-sm font-serif font-bold text-midnightOnyx">
                  {getVerticalTitle()}
                </h3>
              </div>
              <span className="text-[10px] font-mono font-bold bg-emerald-50 text-deepEmerald px-2.5 py-1 rounded-full border border-emerald-200">
                {knowledgeList.length} Ingested Docs
              </span>
            </div>

            {/* Search within Wiki */}
            <div className="relative mb-4">
              <input
                type="text"
                placeholder="Search university brochures, guidelines & criteria..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-softLinen border border-platinumSilver text-xs rounded-xl pl-9 pr-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-deepEmerald"
              />
              <Search className="absolute left-3 top-3 w-3.5 h-3.5 text-steelGray" />
            </div>
          </div>

          {/* Wiki Articles cards */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 pb-4">
            {filteredDocs.map(doc => (
              <div key={doc.id} className="border border-platinumSilver rounded-xl p-3.5 bg-softLinen/20 hover:border-deepEmerald hover:shadow-sm transition-all duration-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold bg-emerald-100/60 text-deepEmerald px-2 py-0.5 rounded uppercase tracking-wider font-mono">
                    {doc.category}
                  </span>
                  <span className="text-[9px] text-steelGray font-semibold font-mono uppercase tracking-wider">
                    {doc.vertical}
                  </span>
                </div>
                <h4 className="font-serif font-bold text-sm text-midnightOnyx">{doc.title}</h4>
                <p className="text-[11px] text-steelGray leading-relaxed font-sans line-clamp-3">{doc.content}</p>
              </div>
            ))}

            {filteredDocs.length === 0 && (
              <div className="py-12 text-center text-xs text-steelGray italic border border-dashed border-platinumSilver rounded-xl flex flex-col items-center justify-center h-full space-y-2">
                <FileText className="w-8 h-8 text-platinumSilver" />
                <span>No matching documents found. Click "+ Upload University Document" to add university brochures!</span>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* UPLOAD UNIVERSITY DOCUMENT MODAL */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl border border-platinumSilver max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex justify-between items-center border-b border-platinumSilver pb-3">
              <div className="flex items-center space-x-2">
                <FileUp className="w-5 h-5 text-deepEmerald" />
                <h3 className="text-base font-serif font-bold text-midnightOnyx">
                  Upload University Document / Brochure
                </h3>
              </div>
              <button
                onClick={() => setShowUploadModal(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-steelGray transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center space-x-2 text-deepEmerald text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{uploadSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {/* Document File Selector */}
              <div className="space-y-1">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-steelGray block">
                  Select Document File (.PDF, .TXT, Brochure Image)
                </label>
                <input
                  type="file"
                  accept=".pdf,.txt,.doc,.docx,image/*"
                  onChange={handleFileUpload}
                  className="w-full bg-softLinen border border-platinumSilver rounded-xl text-xs p-2.5 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-deepEmerald file:text-white cursor-pointer"
                />
                {fileName && (
                  <span className="text-[10px] font-mono text-emerald-700 block mt-1">Loaded: {fileName}</span>
                )}
              </div>

              {/* Document Title / University Name */}
              <div className="space-y-1">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-steelGray block">
                  Document Title / University Name
                </label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. ISBM University Executive MBA Prospectus 2026"
                  className="w-full bg-white border border-platinumSilver rounded-xl text-xs p-3 focus:ring-1 focus:ring-deepEmerald outline-none"
                />
              </div>

              {/* Category Selection */}
              <div className="space-y-1">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-steelGray block">
                  Knowledge Category
                </label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full bg-white border border-platinumSilver rounded-xl text-xs p-3 focus:ring-1 focus:ring-deepEmerald outline-none"
                >
                  <option value="Admissions">Admissions & Eligibility Criteria</option>
                  <option value="Fees & Scholarships">Fees, Instalments & Scholarships</option>
                  <option value="Placement Stats">Placement Statistics & Recruiters</option>
                  <option value="Syllabus Guidelines">Course Syllabus & Curriculum</option>
                  <option value="General Policy">General University Guidelines</option>
                </select>
              </div>

              {/* Document Content / Guidelines text */}
              <div className="space-y-1">
                <label className="text-[10px] font-mono font-bold uppercase tracking-wider text-steelGray block">
                  Document Text & Guidelines (RAG Indexable Content)
                </label>
                <textarea
                  rows={4}
                  required
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder="Paste or edit the document text content here. e.g. Executive MBA requires minimum 3 years work experience, fee is ₹1,50,000 payable in 3 installments..."
                  className="w-full bg-white border border-platinumSilver rounded-xl text-xs p-3 focus:ring-1 focus:ring-deepEmerald outline-none font-sans leading-relaxed"
                />
              </div>

              <div className="flex space-x-3 pt-2">
                <button
                  type="submit"
                  disabled={isUploading || !docTitle.trim() || !docContent.trim()}
                  className="flex-1 py-3 bg-deepEmerald hover:bg-emerald-900 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-colors shadow-md flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-emerald-300" />
                  <span>{isUploading ? 'Ingesting into RAG Engine...' : 'Index & Save to RAG Engine'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-3 bg-white border border-platinumSilver rounded-xl text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
