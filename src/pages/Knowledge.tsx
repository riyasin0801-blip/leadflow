import React, { useState, useEffect } from 'react';
import { type UserProfile, type VerticalKnowledge, db } from '../db/base44BaaS';
import { Search, BrainCircuit, FileText, Send, Sparkles, BookOpen, Quote } from 'lucide-react';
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

  useEffect(() => {
    // Filter knowledge by vertical
    const kList = db.getKnowledge().filter(k => k.vertical === industryMask);
    setKnowledgeList(kList);

    // Initialize mock conversation session history from local storage or defaults
    const storedHistory = localStorage.getItem(`leadflow_chat_${industryMask}`);
    if (storedHistory) {
      setChatHistory(JSON.parse(storedHistory));
    } else {
      const welcomeMsg: ChatMessage = {
        sender: 'assistant',
        text: `Hello ${currentUser.full_name}, I am your RAG Nexus Assistant. Ask me anything regarding our operational interaction records (NexusLog) or the active industry documentation (${
          industryMask === 'education' ? 'University Syllabus' : industryMask === 'healthcare' ? 'Medical wiki' : 'RERA Regulations'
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
      // Look for matches inside local knowledge tables and nexus interaction logs
      const lowerQ = userMsg.text.toLowerCase();
      let matchedDoc = knowledgeList.find(k => 
        lowerQ.includes(k.title.toLowerCase()) || 
        k.content.toLowerCase().split(' ').some(word => word.length > 4 && lowerQ.includes(word))
      );

      // Default fallback match if no query match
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
        responseText = `I could not locate specific grounding guidelines matching your query. Please refer to standard corporate onboarding documents.`;
      }

      // Add RAG response
      const assistantMsg: ChatMessage = {
        sender: 'assistant',
        text: responseText,
        citations,
        timestamp: new Date().toLocaleTimeString()
      };

      saveHistory([...newHistory, assistantMsg]);
      setIsAnswering(false);
    }, 1500);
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
    <div className="space-y-6 select-none p-2 h-full">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-platinumSilver pb-4 gap-4">
        <div>
          <h2 className="text-3xl font-serif font-bold text-midnightOnyx">
            RAG Semantic Nexus Engine
          </h2>
          <p className="text-sm text-steelGray">
            Dual-retrieval RAG semantic engine compiling vertical guidelines and client history notes.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        
        {/* RAG Q&A Assistant Chat */}
        <div className="bg-white rounded-xl border border-platinumSilver p-5 shadow-sm flex flex-col justify-between h-[520px]">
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
                    ? 'bg-deepImperialBlue text-white rounded-br-none shadow-sm'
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
                  <span className="font-mono text-[10px]">Retrieving indices & executing RAG compilation...</span>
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
              placeholder="Ask regarding billing criteria, scholarships, or procedures..."
              className="flex-1 bg-softLinen border border-platinumSilver rounded-xl text-xs px-3.5 py-3 focus:outline-none focus:ring-1 focus:ring-deepEmerald focus:border-deepEmerald"
            />
            <button
              type="submit"
              disabled={isAnswering || !question.trim()}
              className={`p-3 rounded-xl shadow transition-colors flex items-center justify-center ${
                question.trim() && !isAnswering
                  ? 'bg-deepEmerald text-white hover:bg-emerald-800'
                  : 'bg-platinumSilver text-steelGray cursor-not-allowed'
              }`}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Documentation Wiki Library */}
        <div className="bg-white rounded-xl border border-platinumSilver p-5 shadow-sm flex flex-col justify-between h-[520px]">
          <div>
            <div className="border-b border-platinumSilver pb-3 mb-4 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-5 h-5 text-deepImperialBlue" />
                <h3 className="text-sm font-serif font-bold text-midnightOnyx">
                  {getVerticalTitle()}
                </h3>
              </div>
            </div>

            {/* Search within Wiki */}
            <div className="relative mb-4">
              <input
                type="text"
                placeholder="Search articles & guidelines..."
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
              <div key={doc.id} className="border border-platinumSilver rounded-xl p-3 bg-softLinen/20 hover:border-deepImperialBlue hover:shadow-sm transition-all duration-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold bg-blue-900/10 text-deepImperialBlue px-2 py-0.5 rounded uppercase tracking-wider font-mono">
                    {doc.category}
                  </span>
                  <span className="text-[9px] text-steelGray font-semibold font-mono uppercase tracking-wider">
                    {doc.vertical}
                  </span>
                </div>
                <h4 className="font-serif font-bold text-sm text-midnightOnyx">{doc.title}</h4>
                <p className="text-[11px] text-steelGray leading-relaxed font-sans">{doc.content}</p>
              </div>
            ))}

            {filteredDocs.length === 0 && (
              <div className="py-12 text-center text-xs text-steelGray italic border border-dashed border-platinumSilver rounded-xl flex flex-col items-center justify-center h-full">
                <FileText className="w-8 h-8 text-platinumSilver mb-2" />
                <span>No matching library documentation articles found.</span>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
