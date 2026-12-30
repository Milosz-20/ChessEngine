def perft(board, depth):
    if depth == 0:
        return 1
    nodes = 0
    for move in board.generate_legal_moves():
        board.make_move(move)
        nodes += perft(board, depth-1)
        board.unmake_move(move)
    return nodes