/**
 * nkchess.js - Modul JavaScript untuk permainan catur lengkap
 * @version 1.0.0
 * @license MIT
 */

const nkchess = (function() {
    // Konstanta untuk jenis piece
    const PAWN = 'p';
    const KNIGHT = 'n';
    const BISHOP = 'b';
    const ROOK = 'r';
    const QUEEN = 'q';
    const KING = 'k';

    // Konstanta untuk warna
    const WHITE = 'w';
    const BLACK = 'b';

    // Notasi untuk square kosong
    const EMPTY = null;

    // Arah movement untuk setiap piece
    const PIECE_OFFSETS = {
        [PAWN]: { 
            [WHITE]: [[-1, 0], [-2, 0], [-1, -1], [-1, 1]],
            [BLACK]: [[1, 0], [2, 0], [1, -1], [1, 1]]
        },
        [KNIGHT]: [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]],
        [BISHOP]: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
        [ROOK]: [[-1, 0], [0, -1], [0, 1], [1, 0]],
        [QUEEN]: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
        [KING]: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
    };

    // Simbol Unicode untuk pieces
    const UNICODE_PIECES = {
        [WHITE]: {
            [PAWN]: '♙',
            [KNIGHT]: '♘',
            [BISHOP]: '♗',
            [ROOK]: '♖',
            [QUEEN]: '♕',
            [KING]: '♔'
        },
        [BLACK]: {
            [PAWN]: '♟',
            [KNIGHT]: '♞',
            [BISHOP]: '♝',
            [ROOK]: '♜',
            [QUEEN]: '♛',
            [KING]: '♚'
        }
    };

    /**
     * Kelas utama untuk permainan catur
     */
    class Chess {
        constructor(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') {
            this.load(fen);
            this._history = [];
            this._gameOver = false;
            this._winner = null;
            this._draw = false;
        }

        /**
         * Memuat posisi dari string FEN
         * @param {string} fen - String FEN yang merepresentasikan posisi papan
         */
        load(fen) {
            // Parse FEN string
            const tokens = fen.split(/\s+/);
            
            // Parse board position
            const position = tokens[0];
            const rows = position.split('/');
            
            // Setup board
            this._board = new Array(8);
            for (let i = 0; i < 8; i++) {
                this._board[i] = new Array(8).fill(EMPTY);
            }
            
            let row = 0, col = 0;
            for (let i = 0; i < rows.length; i++) {
                row = i;
                col = 0;
                
                for (let j = 0; j < rows[i].length; j++) {
                    const c = rows[i][j];
                    
                    if (isNaN(c)) {
                        const color = c === c.toUpperCase() ? WHITE : BLACK;
                        const type = c.toLowerCase();
                        this._board[row][col] = { color, type };
                        col++;
                    } else {
                        col += parseInt(c, 10);
                    }
                }
            }
            
            // Parse turn
            this._turn = tokens[1] === 'w' ? WHITE : BLACK;
            
            // Parse castling availability
            this._castling = {
                [WHITE]: { kingside: tokens[2].includes('K'), queenside: tokens[2].includes('Q') },
                [BLACK]: { kingside: tokens[2].includes('k'), queenside: tokens[2].includes('q') }
            };
            
            // Parse en passant target square
            this._enPassant = tokens[3] === '-' ? null : this.algebraicToCoords(tokens[3]);
            
            // Parse halfmove clock and fullmove number
            this._halfMoveClock = parseInt(tokens[4], 10);
            this._fullMoveNumber = parseInt(tokens[5], 10);
            
            // Update king positions
            this._updateKingPositions();
            
            // Reset history
            this._history = [];
        }

        /**
         * Mengembalikan string FEN dari posisi saat ini
         * @returns {string} String FEN
         */
        fen() {
            let fen = '';
            
            // Board position
            for (let row = 0; row < 8; row++) {
                let emptyCount = 0;
                
                for (let col = 0; col < 8; col++) {
                    const piece = this._board[row][col];
                    
                    if (piece === EMPTY) {
                        emptyCount++;
                    } else {
                        if (emptyCount > 0) {
                            fen += emptyCount;
                            emptyCount = 0;
                        }
                        
                        const c = piece.color === WHITE 
                            ? piece.type.toUpperCase() 
                            : piece.type.toLowerCase();
                        fen += c;
                    }
                }
                
                if (emptyCount > 0) {
                    fen += emptyCount;
                }
                
                if (row < 7) {
                    fen += '/';
                }
            }
            
            // Turn
            fen += ` ${this._turn === WHITE ? 'w' : 'b'}`;
            
            // Castling availability
            let castling = '';
            if (this._castling[WHITE].kingside) castling += 'K';
            if (this._castling[WHITE].queenside) castling += 'Q';
            if (this._castling[BLACK].kingside) castling += 'k';
            if (this._castling[BLACK].queenside) castling += 'q';
            fen += ` ${castling || '-'}`;
            
            // En passant target square
            fen += ` ${this._enPassant ? this.coordsToAlgebraic(this._enPassant) : '-'}`;
            
            // Halfmove clock and fullmove number
            fen += ` ${this._halfMoveClock} ${this._fullMoveNumber}`;
            
            return fen;
        }

        /**
         * Memindahkan piece dari from ke to
         * @param {string} from - Kotak asal dalam notasi aljabar (e.g., 'e2')
         * @param {string} to - Kotak tujuan dalam notasi aljabar (e.g., 'e4')
         * @param {string} promotion - Jenis piece untuk promosi (optional)
         * @returns {Object|null} Move object jika valid, null jika tidak valid
         */
        move(from, to, promotion = null) {
            if (this._gameOver) return null;
            
            const fromCoords = this.algebraicToCoords(from);
            const toCoords = this.algebraicToCoords(to);
            
            if (!fromCoords || !toCoords) return null;
            
            const piece = this._board[fromCoords.row][fromCoords.col];
            if (!piece || piece.color !== this._turn) return null;
            
            // Generate semua moves legal dan cari yang sesuai
            const legalMoves = this._generateMoves();
            const move = legalMoves.find(m => 
                m.from.row === fromCoords.row && 
                m.from.col === fromCoords.col &&
                m.to.row === toCoords.row && 
                m.to.col === toCoords.col
            );
            
            if (!move) return null;
            
            // Handle promosi
            if (promotion && move.promotion) {
                move.promotion = promotion;
            }
            
            // Eksekusi move
            return this._executeMove(move);
        }

        /**
         * Membatalkan move terakhir
         * @returns {Object|null} Move object yang dibatalkan
         */
        undo() {
            if (this._history.length === 0) return null;
            
            const move = this._history.pop();
            
            // Restore board state
            this._board[move.from.row][move.from.col] = move.piece;
            this._board[move.to.row][move.to.col] = move.captured;
            
            // Handle castling
            if (move.castling) {
                if (move.castling === 'kingside') {
                    this._board[move.to.row][7] = this._board[move.to.row][5];
                    this._board[move.to.row][5] = EMPTY;
                } else if (move.castling === 'queenside') {
                    this._board[move.to.row][0] = this._board[move.to.row][3];
                    this._board[move.to.row][3] = EMPTY;
                }
            }
            
            // Handle en passant
            if (move.enPassant) {
                this._board[move.enPassant.row][move.enPassant.col] = { 
                    color: move.piece.color === WHITE ? BLACK : WHITE, 
                    type: PAWN 
                };
            }
            
            // Restore state variables
            this._turn = move.turn;
            this._castling = JSON.parse(JSON.stringify(move.castlingState));
            this._enPassant = move.enPassantTarget;
            this._halfMoveClock = move.halfMoveClock;
            this._fullMoveNumber = move.fullMoveNumber;
            
            // Update king positions
            this._updateKingPositions();
            
            // Reset game over status
            this._gameOver = false;
            this._winner = null;
            this._draw = false;
            
            return move;
        }

        /**
         * Mengembalikan papan dalam bentuk array 2D
         * @returns {Array} Array 2D representasi papan
         */
        board() {
            const board = [];
            
            for (let row = 0; row < 8; row++) {
                const boardRow = [];
                
                for (let col = 0; col < 8; col++) {
                    const piece = this._board[row][col];
                    
                    if (piece === EMPTY) {
                        boardRow.push(EMPTY);
                    } else {
                        boardRow.push({
                            type: piece.type,
                            color: piece.color,
                            symbol: UNICODE_PIECES[piece.color][piece.type]
                        });
                    }
                }
                
                board.push(boardRow);
            }
            
            return board;
        }

        /**
         * Memeriksa apakah raja dalam keadaan skak
         * @param {string} color - Warna yang akan diperiksa (optional, default: turn saat ini)
         * @returns {boolean} True jika dalam keadaan skak
         */
        inCheck(color = this._turn) {
            const kingPos = this._kingPositions[color];
            return this._isSquareAttacked(kingPos.row, kingPos.col, color === WHITE ? BLACK : WHITE);
        }

        /**
         * Memeriksa apakah raja dalam keadaan skak mat
         * @param {string} color - Warna yang akan diperiksa (optional, default: turn saat ini)
         * @returns {boolean} True jika dalam keadaan skak mat
         */
        inCheckmate(color = this._turn) {
            return this.inCheck(color) && this._generateMoves(color).length === 0;
        }

        /**
         * Memeriksa apakah permainan dalam keadaan stalemate
         * @param {string} color - Warna yang akan diperiksa (optional, default: turn saat ini)
         * @returns {boolean} True jika dalam keadaan stalemate
         */
        inStalemate(color = this._turn) {
            return !this.inCheck(color) && this._generateMoves(color).length === 0;
        }

        /**
         * Memeriksa apakah permainan sudah berakhir
         * @returns {boolean} True jika permainan sudah berakhir
         */
        isGameOver() {
            return this._gameOver;
        }

        /**
         * Mengembalikan pemenang jika ada
         * @returns {string|null} 'w', 'b', atau null
         */
        winner() {
            return this._winner;
        }

        /**
         * Memeriksa apakah permainan berakhir dengan draw
         * @returns {boolean} True jika draw
         */
        isDraw() {
            return this._draw;
        }

        /**
         * Mengembalikan giliran saat ini
         * @returns {string} 'w' atau 'b'
         */
        turn() {
            return this._turn;
        }

        /**
         * Mengembalikan history moves
         * @returns {Array} Array of move objects
         */
        history() {
            return this._history.map(move => ({
                from: this.coordsToAlgebraic(move.from),
                to: this.coordsToAlgebraic(move.to),
                piece: move.piece,
                captured: move.captured,
                promotion: move.promotion,
                castling: move.castling,
                enPassant: move.enPassant,
                san: this._toSan(move)
            }));
        }

        /**
         * Mengonversi koordinat ke notasi aljabar
         * @param {Object} coords - Object dengan row dan col
         * @returns {string} Notasi aljabar (e.g., 'e4')
         */
        coordsToAlgebraic(coords) {
            if (!coords || coords.row < 0 || coords.row > 7 || coords.col < 0 || coords.col > 7) {
                return null;
            }
            
            const file = String.fromCharCode(97 + coords.col);
            const rank = 8 - coords.row;
            return file + rank;
        }

        /**
         * Mengonversi notasi aljabar ke koordinat
         * @param {string} algebraic - Notasi aljabar (e.g., 'e4')
         * @returns {Object} Object dengan row dan col
         */
        algebraicToCoords(algebraic) {
            if (algebraic.length !== 2) return null;
            
            const file = algebraic.charCodeAt(0) - 97;
            const rank = 8 - parseInt(algebraic[1], 10);
            
            if (file < 0 || file > 7 || rank < 0 || rank > 7) {
                return null;
            }
            
            return { row: rank, col: file };
        }

        /**
         * Memperbarui posisi raja untuk kedua warna
         */
        _updateKingPositions() {
            this._kingPositions = {
                [WHITE]: null,
                [BLACK]: null
            };
            
            for (let row = 0; row < 8; row++) {
                for (let col = 0; col < 8; col++) {
                    const piece = this._board[row][col];
                    if (piece && piece.type === KING) {
                        this._kingPositions[piece.color] = { row, col };
                    }
                }
            }
        }

        /**
         * Menghasilkan semua moves legal untuk warna tertentu
         * @param {string} color - Warna (optional, default: turn saat ini)
         * @returns {Array} Array of move objects
         */
        _generateMoves(color = this._turn) {
            const moves = [];
            
            for (let row = 0; row < 8; row++) {
                for (let col = 0; col < 8; col++) {
                    const piece = this._board[row][col];
                    
                    if (piece && piece.color === color) {
                        moves.push(...this._generateMovesForPiece(row, col));
                    }
                }
            }
            
            return moves.filter(move => !this._wouldLeaveKingInCheck(move));
        }

        /**
         * Menghasilkan moves untuk piece tertentu
         * @param {number} row - Baris piece
         * @param {number} col - Kolom piece
         * @returns {Array} Array of move objects
         */
        _generateMovesForPiece(row, col) {
            const piece = this._board[row][col];
            const moves = [];
            
            switch (piece.type) {
                case PAWN:
                    moves.push(...this._generatePawnMoves(row, col));
                    break;
                case KNIGHT:
                    moves.push(...this._generateKnightMoves(row, col));
                    break;
                case BISHOP:
                    moves.push(...this._generateSliderMoves(row, col, PIECE_OFFSETS[BISHOP]));
                    break;
                case ROOK:
                    moves.push(...this._generateSliderMoves(row, col, PIECE_OFFSETS[ROOK]));
                    break;
                case QUEEN:
                    moves.push(...this._generateSliderMoves(row, col, PIECE_OFFSETS[QUEEN]));
                    break;
                case KING:
                    moves.push(...this._generateKingMoves(row, col));
                    break;
            }
            
            return moves;
        }

        /**
         * Menghasilkan moves untuk pawn
         * @param {number} row - Baris pawn
         * @param {number} col - Kolom pawn
         * @returns {Array} Array of move objects
         */
        _generatePawnMoves(row, col) {
            const piece = this._board[row][col];
            const moves = [];
            const direction = piece.color === WHITE ? -1 : 1;
            const startRow = piece.color === WHITE ? 6 : 1;
            
            // Move forward satu kotak
            if (this._isInBounds(row + direction, col) && 
                this._board[row + direction][col] === EMPTY) {
                
                moves.push(this._createMove(row, col, row + direction, col));
                
                // Move forward dua kotak dari posisi awal
                if (row === startRow && 
                    this._board[row + 2 * direction][col] === EMPTY) {
                    
                    moves.push(this._createMove(row, col, row + 2 * direction, col));
                }
            }
            
            // Capture diagonal
            for (const captureCol of [col - 1, col + 1]) {
                if (this._isInBounds(row + direction, captureCol)) {
                    const target = this._board[row + direction][captureCol];
                    
                    // Normal capture
                    if (target !== EMPTY && target.color !== piece.color) {
                        moves.push(this._createMove(row, col, row + direction, captureCol));
                    }
                    
                    // En passant
                    if (this._enPassant && 
                        this._enPassant.row === row + direction && 
                        this._enPassant.col === captureCol) {
                        
                        const enPassantMove = this._createMove(row, col, row + direction, captureCol);
                        enPassantMove.enPassant = { row, col: captureCol };
                        moves.push(enPassantMove);
                    }
                }
            }
            
            // Tambahkan promosi untuk moves yang mencapai baris terakhir
            moves.forEach(move => {
                const promotionRow = piece.color === WHITE ? 0 : 7;
                if (move.to.row === promotionRow) {
                    move.promotion = true;
                }
            });
            
            return moves;
        }

        /**
         * Menghasilkan moves untuk knight
         * @param {number} row - Baris knight
         * @param {number} col - Kolom knight
         * @returns {Array} Array of move objects
         */
        _generateKnightMoves(row, col) {
            const moves = [];
            const piece = this._board[row][col];
            
            for (const offset of PIECE_OFFSETS[KNIGHT]) {
                const newRow = row + offset[0];
                const newCol = col + offset[1];
                
                if (this._isInBounds(newRow, newCol)) {
                    const target = this._board[newRow][newCol];
                    
                    if (target === EMPTY || target.color !== piece.color) {
                        moves.push(this._createMove(row, col, newRow, newCol));
                    }
                }
            }
            
            return moves;
        }

        /**
         * Menghasilkan moves untuk sliding pieces (bishop, rook, queen)
         * @param {number} row - Baris piece
         * @param {number} col - Kolom piece
         * @param {Array} offsets - Array of offset directions
         * @returns {Array} Array of move objects
         */
        _generateSliderMoves(row, col, offsets) {
            const moves = [];
            const piece = this._board[row][col];
            
            for (const offset of offsets) {
                let newRow = row + offset[0];
                let newCol = col + offset[1];
                
                while (this._isInBounds(newRow, newCol)) {
                    const target = this._board[newRow][newCol];
                    
                    if (target === EMPTY) {
                        moves.push(this._createMove(row, col, newRow, newCol));
                    } else {
                        if (target.color !== piece.color) {
                            moves.push(this._createMove(row, col, newRow, newCol));
                        }
                        break;
                    }
                    
                    newRow += offset[0];
                    newCol += offset[1];
                }
            }
            
            return moves;
        }

        /**
         * Menghasilkan moves untuk king
         * @param {number} row - Baris king
         * @param {number} col - Kolom king
         * @returns {Array} Array of move objects
         */
        _generateKingMoves(row, col) {
            const moves = [];
            const piece = this._board[row][col];
            
            // Normal moves
            for (const offset of PIECE_OFFSETS[KING]) {
                const newRow = row + offset[0];
                const newCol = col + offset[1];
                
                if (this._isInBounds(newRow, newCol)) {
                    const target = this._board[newRow][newCol];
                    
                    if (target === EMPTY || target.color !== piece.color) {
                        moves.push(this._createMove(row, col, newRow, newCol));
                    }
                }
            }
            
            // Castling
            if (!this.inCheck(piece.color)) {
                // Kingside castling
                if (this._castling[piece.color].kingside) {
                    if (this._board[row][5] === EMPTY && 
                        this._board[row][6] === EMPTY &&
                        !this._isSquareAttacked(row, 5, piece.color === WHITE ? BLACK : WHITE) &&
                        !this._isSquareAttacked(row, 6, piece.color === WHITE ? BLACK : WHITE)) {
                        
                        const castlingMove = this._createMove(row, col, row, 6);
                        castlingMove.castling = 'kingside';
                        moves.push(castlingMove);
                    }
                }
                
                // Queenside castling
                if (this._castling[piece.color].queenside) {
                    if (this._board[row][1] === EMPTY && 
                        this._board[row][2] === EMPTY &&
                        this._board[row][3] === EMPTY &&
                        !this._isSquareAttacked(row, 2, piece.color === WHITE ? BLACK : WHITE) &&
                        !this._isSquareAttacked(row, 3, piece.color === WHITE ? BLACK : WHITE)) {
                        
                        const castlingMove = this._createMove(row, col, row, 2);
                        castlingMove.castling = 'queenside';
                        moves.push(castlingMove);
                    }
                }
            }
            
            return moves;
        }

        /**
         * Memeriksa apakah square diserang oleh warna tertentu
         * @param {number} row - Baris square
         * @param {number} col - Kolom square
         * @param {string} byColor - Warna yang menyerang
         * @returns {boolean} True jika square diserang
         */
        _isSquareAttacked(row, col, byColor) {
            // Periksa serangan oleh pawn
            const pawnDirection = byColor === WHITE ? -1 : 1;
            for (const offset of [[pawnDirection, -1], [pawnDirection, 1]]) {
                const attackRow = row + offset[0];
                const attackCol = col + offset[1];
                
                if (this._isInBounds(attackRow, attackCol)) {
                    const piece = this._board[attackRow][attackCol];
                    if (piece && piece.color === byColor && piece.type === PAWN) {
                        return true;
                    }
                }
            }
            
            // Periksa serangan oleh knight
            for (const offset of PIECE_OFFSETS[KNIGHT]) {
                const attackRow = row + offset[0];
                const attackCol = col + offset[1];
                
                if (this._isInBounds(attackRow, attackCol)) {
                    const piece = this._board[attackRow][attackCol];
                    if (piece && piece.color === byColor && piece.type === KNIGHT) {
                        return true;
                    }
                }
            }
            
            // Periksa serangan oleh king
            for (const offset of PIECE_OFFSETS[KING]) {
                const attackRow = row + offset[0];
                const attackCol = col + offset[1];
                
                if (this._isInBounds(attackRow, attackCol)) {
                    const piece = this._board[attackRow][attackCol];
                    if (piece && piece.color === byColor && piece.type === KING) {
                        return true;
                    }
                }
            }
            
            // Periksa serangan oleh sliding pieces (bishop, rook, queen)
            for (const offset of PIECE_OFFSETS[BISHOP].concat(PIECE_OFFSETS[ROOK])) {
                let attackRow = row + offset[0];
                let attackCol = col + offset[1];
                
                while (this._isInBounds(attackRow, attackCol)) {
                    const piece = this._board[attackRow][attackCol];
                    
                    if (piece !== EMPTY) {
                        if (piece.color === byColor) {
                            const isBishop = piece.type === BISHOP;
                            const isRook = piece.type === ROOK;
                            const isQueen = piece.type === QUEEN;
                            
                            if ((isBishop && PIECE_OFFSETS[BISHOP].some(o => o[0] === offset[0] && o[1] === offset[1])) ||
                                (isRook && PIECE_OFFSETS[ROOK].some(o => o[0] === offset[0] && o[1] === offset[1])) ||
                                isQueen) {
                                return true;
                            }
                        }
                        break;
                    }
                    
                    attackRow += offset[0];
                    attackCol += offset[1];
                }
            }
            
            return false;
        }

        /**
         * Memeriksa apakah move akan meninggalkan king dalam keadaan skak
         * @param {Object} move - Move object
         * @returns {boolean} True jika king dalam skak setelah move
         */
        _wouldLeaveKingInCheck(move) {
            // Simulasikan move
            const piece = this._board[move.from.row][move.from.col];
            const captured = this._board[move.to.row][move.to.col];
            
            // Eksekusi move
            this._board[move.to.row][move.to.col] = piece;
            this._board[move.from.row][move.from.col] = EMPTY;
            
            // Handle castling
            let rookMove = null;
            if (move.castling) {
                if (move.castling === 'kingside') {
                    rookMove = {
                        from: { row: move.from.row, col: 7 },
                        to: { row: move.from.row, col: 5 }
                    };
                    this._board[rookMove.to.row][rookMove.to.col] = this._board[rookMove.from.row][rookMove.from.col];
                    this._board[rookMove.from.row][rookMove.from.col] = EMPTY;
                } else if (move.castling === 'queenside') {
                    rookMove = {
                        from: { row: move.from.row, col: 0 },
                        to: { row: move.from.row, col: 3 }
                    };
                    this._board[rookMove.to.row][rookMove.to.col] = this._board[rookMove.from.row][rookMove.from.col];
                    this._board[rookMove.from.row][rookMove.from.col] = EMPTY;
                }
            }
            
            // Handle en passant
            let enPassantCapture = null;
            if (move.enPassant) {
                enPassantCapture = this._board[move.enPassant.row][move.enPassant.col];
                this._board[move.enPassant.row][move.enPassant.col] = EMPTY;
            }
            
            // Update king position jika king bergerak
            let originalKingPos = null;
            if (piece.type === KING) {
                originalKingPos = { ...this._kingPositions[piece.color] };
                this._kingPositions[piece.color] = { row: move.to.row, col: move.to.col };
            }
            
            // Periksa apakah king dalam skak
            const inCheck = this._isSquareAttacked(
                this._kingPositions[piece.color].row, 
                this._kingPositions[piece.color].col, 
                piece.color === WHITE ? BLACK : WHITE
            );
            
            // Undo move
            this._board[move.from.row][move.from.col] = piece;
            this._board[move.to.row][move.to.col] = captured;
            
            // Undo castling
            if (rookMove) {
                this._board[rookMove.from.row][rookMove.from.col] = this._board[rookMove.to.row][rookMove.to.col];
                this._board[rookMove.to.row][rookMove.to.col] = EMPTY;
            }
            
            // Undo en passant
            if (enPassantCapture) {
                this._board[move.enPassant.row][move.enPassant.col] = enPassantCapture;
            }
            
            // Restore king position
            if (originalKingPos) {
                this._kingPositions[piece.color] = originalKingPos;
            }
            
            return inCheck;
        }

        /**
         * Membuat move object
         * @param {number} fromRow - Baris asal
         * @param {number} fromCol - Kolom asal
         * @param {number} toRow - Baris tujuan
         * @param {number} toCol - Kolom tujuan
         * @returns {Object} Move object
         */
        _createMove(fromRow, fromCol, toRow, toCol) {
            return {
                from: { row: fromRow, col: fromCol },
                to: { row: toRow, col: toCol },
                piece: this._board[fromRow][fromCol],
                captured: this._board[toRow][toCol],
                promotion: false,
                castling: null,
                enPassant: null
            };
        }

        /**
         * Mengeksekusi move
         * @param {Object} move - Move object
         * @returns {Object} Move object yang dieksekusi
         */
        _executeMove(move) {
            const piece = this._board[move.from.row][move.from.col];
            const captured = this._board[move.to.row][move.to.col];
            
            // Simpan state saat ini untuk history
            const historyMove = {
                ...move,
                turn: this._turn,
                castlingState: JSON.parse(JSON.stringify(this._castling)),
                enPassantTarget: this._enPassant,
                halfMoveClock: this._halfMoveClock,
                fullMoveNumber: this._fullMoveNumber
            };
            
            // Eksekusi move
            this._board[move.to.row][move.to.col] = piece;
            this._board[move.from.row][move.from.col] = EMPTY;
            
            // Handle promosi
            if (move.promotion) {
                const promotionType = typeof move.promotion === 'string' ? move.promotion : QUEEN;
                this._board[move.to.row][move.to.col] = { 
                    color: piece.color, 
                    type: promotionType 
                };
                historyMove.promotion = promotionType;
            }
            
            // Handle castling
            if (move.castling) {
                if (move.castling === 'kingside') {
                    this._board[move.to.row][5] = this._board[move.to.row][7];
                    this._board[move.to.row][7] = EMPTY;
                } else if (move.castling === 'queenside') {
                    this._board[move.to.row][3] = this._board[move.to.row][0];
                    this._board[move.to.row][0] = EMPTY;
                }
                
                // Hilangkan hak castling
                this._castling[piece.color].kingside = false;
                this._castling[piece.color].queenside = false;
            }
            
            // Handle en passant
            if (move.enPassant) {
                historyMove.captured = this._board[move.enPassant.row][move.enPassant.col];
                this._board[move.enPassant.row][move.enPassant.col] = EMPTY;
            }
            
            // Update hak castling jika rook atau king bergerak
            if (piece.type === KING) {
                this._castling[piece.color].kingside = false;
                this._castling[piece.color].queenside = false;
                this._kingPositions[piece.color] = { row: move.to.row, col: move.to.col };
            } else if (piece.type === ROOK) {
                if (move.from.col === 0) { // Queenside rook
                    this._castling[piece.color].queenside = false;
                } else if (move.from.col === 7) { // Kingside rook
                    this._castling[piece.color].kingside = false;
                }
            }
            
            // Set en passant target
            this._enPassant = null;
            if (piece.type === PAWN && Math.abs(move.from.row - move.to.row) === 2) {
                this._enPassant = { 
                    row: (move.from.row + move.to.row) / 2, 
                    col: move.from.col 
                };
            }
            
            // Update halfmove clock
            if (piece.type === PAWN || captured !== EMPTY) {
                this._halfMoveClock = 0;
            } else {
                this._halfMoveClock++;
            }
            
            // Update fullmove number
            if (this._turn === BLACK) {
                this._fullMoveNumber++;
            }
            
            // Ganti turn
            this._turn = this._turn === WHITE ? BLACK : WHITE;
            
            // Tambahkan ke history
            this._history.push(historyMove);
            
            // Periksa akhir permainan
            const moves = this._generateMoves();
            
            if (moves.length === 0) {
                this._gameOver = true;
                
                if (this.inCheck()) {
                    this._winner = this._turn === WHITE ? BLACK : WHITE;
                } else {
                    this._draw = true;
                }
            }
            
            return historyMove;
        }

        /**
         * Memeriksa apakah koordinat berada dalam batas papan
         * @param {number} row - Baris
         * @param {number} col - Kolom
         * @returns {boolean} True jika dalam batas
         */
        _isInBounds(row, col) {
            return row >= 0 && row < 8 && col >= 0 && col < 8;
        }

        /**
         * Mengonversi move ke notasi SAN (Standard Algebraic Notation)
         * @param {Object} move - Move object
         * @returns {string} Notasi SAN
         */
        _toSan(move) {
            // Implementation sederhana - dalam implementasi nyata akan lebih kompleks
            const from = this.coordsToAlgebraic(move.from);
            const to = this.coordsToAlgebraic(move.to);
            
            let san = '';
            
            if (move.piece.type !== PAWN) {
                san += move.piece.type.toUpperCase();
            }
            
            if (move.captured !== EMPTY) {
                if (move.piece.type === PAWN) {
                    san += from[0];
                }
                san += 'x';
            }
            
            san += to;
            
            if (move.promotion) {
                san += '=' + move.promotion.toUpperCase();
            }
            
            // Simulasikan move untuk memeriksa skak/mat
            this._executeMove(move);
            
            if (this.inCheckmate()) {
                san += '#';
            } else if (this.inCheck()) {
                san += '+';
            }
            
            this.undo();
            
            return san;
        }
    }

    return {
        Chess,
        // Konstanta untuk penggunaan external
        PAWN,
        KNIGHT,
        BISHOP,
        ROOK,
        QUEEN,
        KING,
        WHITE,
        BLACK,
        EMPTY
    };
})();

// Export untuk environment yang berbeda
if (typeof module !== 'undefined' && module.exports) {
    module.exports = nkchess;
} else if (typeof window !== 'undefined') {
    window.nkchess = nkchess;
}
